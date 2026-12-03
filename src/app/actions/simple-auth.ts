'use server';

import crypto from 'crypto';
import { dbAdmin, verifyIdToken } from '@/lib/firebase/server';
import { readData, writeData } from '@/lib/data-service';
import { ensureFreshGoogleAccount, sendGoogleGmailMessage } from '@/lib/google-workspace';
import {
  parseAllowedGoogleEmails,
  validateGoogleIdentityClaims,
} from '@/lib/auth/google-identity';
import { getGoogleRecoveryAccountStatus } from '@/lib/auth/google-recovery';
import type { GoogleWorkspaceAccount } from '@/types/google-workspace';
import { diagnosticarAcceso, type DiagnosticoAcceso } from '@/lib/auth/diagnostico-acceso';
import { esPerfilValido, perfilDesdeRolViejo, type Perfil } from '@/lib/auth/perfiles';
import { clavesIguales } from '@/lib/security/claves-iguales';

const AUTH_COLLECTION = 'app-settings';
const AUTH_DOC_ID = 'auth';
const GOOGLE_ACCOUNTS_FILE = '_google-workspace-accounts.json';
const DEFAULT_RECOVERY_EMAIL =
  process.env.AUTH_RECOVERY_EMAIL ||
  process.env.NEXT_PUBLIC_AUTH_ALLOWED_EMAILS?.split(',')[0]?.trim() ||
  'akproduccionessalto@gmail.com';
const SCRYPT_SALT_LEN = 16;
const SCRYPT_KEY_LEN = 64;
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

/**
 * Tope de espera para la base, por el mismo motivo que en la entrada por correo:
 * una consulta colgada dejaba el boton en "Ingresando..." veinticinco segundos y
 * terminaba en un mensaje vago. Si a los ocho segundos no contesto, no va a contestar.
 */
const TOPE_BASE_MS = 8000;

class BaseSinRespuesta extends Error {
  // Se marca con una propiedad ademas del tipo. `instanceof` puede fallar cuando el
  // empaquetador deja dos copias del modulo; una propiedad sobrevive siempre.
  readonly esBaseCaida = true;
}

/**
 * Reconoce que la base fue el problema, venga el fallo de nuestro reloj o de la
 * propia libreria de Firestore (que avisa con UNAVAILABLE, DEADLINE_EXCEEDED o un
 * fallo de red). En todos esos casos la clave del usuario nunca llego a compararse,
 * asi que decirle "contrasena incorrecta" seria mentirle.
 */
function laBaseNoContesto(err: unknown): boolean {
  if (err && typeof err === 'object' && 'esBaseCaida' in err) return true;
  const texto = String((err as { code?: unknown; message?: unknown })?.code ?? '')
    + ' ' + String((err as { message?: unknown })?.message ?? '');
  return /UNAVAILABLE|DEADLINE_EXCEEDED|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|network error|Total timeout|Getting metadata from plugin failed/i
    .test(texto);
}

async function conTopeDeEspera<T>(tarea: Promise<T>, topeMs = TOPE_BASE_MS): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      tarea,
      new Promise<never>((_, rechazar) => {
        reloj = setTimeout(() => rechazar(new BaseSinRespuesta()), topeMs);
      }),
    ]);
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}

const AVISO_BASE_CAIDA =
  'No se pudo conectar con la base de datos. No es tu clave: espera un momento y volve a intentar.';
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const MAX_FAILED_RECOVERY_ATTEMPTS = 5;
const RESET_REQUEST_COOLDOWN_MS = 60 * 1000;
const RESET_REQUEST_WINDOW_MS = 60 * 60 * 1000;
const RESET_REQUEST_WINDOW_LIMIT = 5;
const BACKUP_CODE_COUNT = 8;
const GOOGLE_RECOVERY_MAX_AUTH_AGE_SECONDS = 5 * 60;

type SecurityQuestionKey = 'q1' | 'q2' | 'q3';

type SecurityQuestionConfig = {
  question: string;
  answerHash: string;
};

type BackupRecoveryCode = {
  hash: string;
  createdAt: string;
  usedAt?: string;
};

type SimpleAuthConfig = {
  password?: string;
  passwordHash?: string;
  recoveryEmail?: string;
  securityQuestions?: Partial<Record<SecurityQuestionKey, SecurityQuestionConfig>>;
  backupCodes?: BackupRecoveryCode[];
  resetCodeHash?: string;
  resetCodeExpiresAt?: string;
  resetCodeRequestedAt?: string;
  resetCodeRequestWindowStart?: string;
  resetCodeRequestCount?: number;
  failedLoginCount?: number;
  loginLockedUntil?: string;
  lastFailedLoginAt?: string;
  recoveryFailedCount?: number;
  recoveryLockedUntil?: string;
  lastRecoveryFailedAt?: string;
  lastSuccessfulLoginAt?: string;
  lastSuccessfulRecoveryAt?: string;
  lastEmergencyLoginAt?: string;
  passwordChangedAt?: string;
  recoveryUpdatedAt?: string;
  updatedAt?: string;
};

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function getRecoveryEmail(config: SimpleAuthConfig | null) {
  return normalizeEmail(config?.recoveryEmail || DEFAULT_RECOVERY_EMAIL);
}

function normalizeAnswer(value: string) {
  return value.trim().toLowerCase();
}

function normalizeBackupCode(value: string) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function getActiveLockMessage(lockUntil?: string, reason = 'Por seguridad, espera') {
  if (!lockUntil) return undefined;
  const until = new Date(lockUntil).getTime();
  if (!Number.isFinite(until) || until <= Date.now()) return undefined;
  const minutes = Math.max(1, Math.ceil((until - Date.now()) / 60000));
  return `${reason} ${minutes} minuto(s) antes de volver a intentar.`;
}

function validateNewPassword(newPassword: string) {
  if (newPassword.length < 10) {
    return 'La nueva contrasena debe tener al menos 10 caracteres.';
  }
  if (!/[a-zA-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
    return 'La nueva contrasena debe combinar letras y numeros.';
  }
  return undefined;
}

function hashValue(value: string) {
  const salt = crypto.randomBytes(SCRYPT_SALT_LEN).toString('hex');
  const hash = crypto.scryptSync(value, salt, SCRYPT_KEY_LEN).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyHash(value: string, stored?: string) {
  if (!stored) return false;
  if (stored.startsWith('scrypt:')) {
    const [, salt, hash] = stored.split(':');
    if (!salt || !hash) return false;
    try {
      const derived = crypto.scryptSync(value, salt, SCRYPT_KEY_LEN).toString('hex');
      return crypto.timingSafeEqual(Buffer.from(derived), Buffer.from(hash));
    } catch {
      return false;
    }
  }

  const legacySha = crypto.createHash('sha256').update(value).digest('hex');
  return stored === legacySha;
}

function createResetCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function createBackupCode() {
  const raw = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

async function getAuthDoc() {
  if (!dbAdmin) return null;
  const doc = await dbAdmin.collection(AUTH_COLLECTION).doc(AUTH_DOC_ID).get();
  return doc.exists ? (doc.data() as SimpleAuthConfig) : null;
}

async function saveAuthConfig(config: Partial<SimpleAuthConfig>) {
  if (!dbAdmin) {
    return { success: false, error: 'Base de datos no disponible.' };
  }

  await dbAdmin.collection(AUTH_COLLECTION).doc(AUTH_DOC_ID).set(
    {
      ...config,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
  return { success: true };
}

async function ensurePasswordHash(config: SimpleAuthConfig | null, plainPassword: string) {
  if (!dbAdmin) return;
  if (config?.passwordHash) return;
  if (config?.password && config.password === plainPassword) {
    await saveAuthConfig({ passwordHash: hashValue(plainPassword), password: '' });
  }
}

async function registerFailedLogin(config: SimpleAuthConfig | null) {
  const count = (config?.failedLoginCount || 0) + 1;
  const patch: Partial<SimpleAuthConfig> = {
    failedLoginCount: count,
    lastFailedLoginAt: new Date().toISOString(),
  };

  if (count >= MAX_FAILED_LOGIN_ATTEMPTS) {
    patch.loginLockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
  }

  await saveAuthConfig(patch).catch(() => undefined);
  return patch.loginLockedUntil
    ? 'Hubo demasiados intentos. El acceso queda pausado 15 minutos.'
    : 'Contrasena incorrecta.';
}

async function clearLoginProtection(extra?: Partial<SimpleAuthConfig>) {
  await saveAuthConfig({
    failedLoginCount: 0,
    loginLockedUntil: '',
    lastSuccessfulLoginAt: new Date().toISOString(),
    ...extra,
  }).catch(() => undefined);
}

async function registerFailedRecovery(config: SimpleAuthConfig | null) {
  const count = (config?.recoveryFailedCount || 0) + 1;
  const patch: Partial<SimpleAuthConfig> = {
    recoveryFailedCount: count,
    lastRecoveryFailedAt: new Date().toISOString(),
  };

  if (count >= MAX_FAILED_RECOVERY_ATTEMPTS) {
    patch.recoveryLockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
  }

  await saveAuthConfig(patch).catch(() => undefined);
  return patch.recoveryLockedUntil
    ? 'Hubo demasiados intentos de recuperacion. Espera 15 minutos.'
    : 'Los datos de recuperacion no son correctos.';
}

async function clearRecoveryProtection(extra?: Partial<SimpleAuthConfig>) {
  return saveAuthConfig({
    recoveryFailedCount: 0,
    recoveryLockedUntil: '',
    lastSuccessfulRecoveryAt: new Date().toISOString(),
    ...extra,
  }).catch(() => ({ success: false, error: 'No se pudo guardar la recuperacion.' }));
}

function getConfiguredAdminEmails(): string[] {
  return Array.from(
    new Set([
      DEFAULT_RECOVERY_EMAIL,
      ...(process.env.NEXT_PUBLIC_AUTH_ALLOWED_EMAILS || '')
        .split(',')
        .map((e) => normalizeEmail(e))
        .filter(Boolean),
      ...(process.env.AUTH_ALLOWED_EMAILS || '')
        .split(',')
        .map((e) => normalizeEmail(e))
        .filter(Boolean),
    ])
  );
}

async function resolvePrimaryAdminSessionIdentity(fallbackUserId: string): Promise<{
  email: string;
  role: 'admin';
  userId: string;
  perfil: Perfil;
  modules: string[];
  versionDeSesion: number;
}> {
  const adminEmails = getConfiguredAdminEmails();
  const defaultEmail = adminEmails[0] || DEFAULT_RECOVERY_EMAIL;
  let resolvedEmail = defaultEmail;
  let resolvedUserId = fallbackUserId;
  let resolvedPerfil: Perfil = 'dueno';
  let resolvedModules: string[] = ['all'];
  let resolvedVersion = 1;

  if (dbAdmin) {
    try {
      let foundDoc: FirebaseFirestore.DocumentSnapshot | null = null;
      for (const email of adminEmails) {
        const snap = await conTopeDeEspera(
          dbAdmin.collection('users').where('email', '==', email).limit(1).get(),
          2000
        ).catch(() => null);
        if (snap && !snap.empty) {
          const doc = snap.docs[0];
          const data = doc.data() || {};
          if (data.activo !== false && data.perfil !== 'auditor' && data.role !== 'auditor') {
            foundDoc = doc;
            break;
          }
        }
      }

      if (!foundDoc) {
        const fallbackSnap = await conTopeDeEspera(
          dbAdmin.collection('users').where('role', '==', 'admin').limit(10).get(),
          2000
        ).catch(() => null);
        if (fallbackSnap && !fallbackSnap.empty) {
          const validDocs = fallbackSnap.docs.filter((d) => {
            const data = d.data() || {};
            return data.activo !== false && data.perfil !== 'auditor' && data.role !== 'auditor';
          });
          if (validDocs.length > 0) {
            validDocs.sort((a, b) => {
              const da = a.data() || {};
              const db = b.data() || {};
              const scoreA = da.perfil === 'dueno' ? 2 : da.perfil === 'socio' ? 1 : 0;
              const scoreB = db.perfil === 'dueno' ? 2 : db.perfil === 'socio' ? 1 : 0;
              return scoreB - scoreA;
            });
            foundDoc = validDocs[0];
          }
        }
      }

      if (foundDoc) {
        const data = foundDoc.data() || {};
        resolvedUserId = foundDoc.id;
        if (typeof data.email === 'string' && data.email.trim()) {
          resolvedEmail = data.email.trim().toLowerCase();
        }
        resolvedPerfil = esPerfilValido(data.perfil) && data.perfil !== 'auditor' ? data.perfil : perfilDesdeRolViejo('admin');
        resolvedModules = Array.isArray(data.modules) && data.modules.length > 0 ? data.modules : ['all'];
        resolvedVersion = typeof data.versionDeSesion === 'number' ? data.versionDeSesion : 1;
      } else {
        const docRef = await conTopeDeEspera(
          dbAdmin.collection('users').add({
            email: defaultEmail,
            passwordHash: '',
            role: 'admin',
            perfil: 'dueno',
            modules: ['all'],
            versionDeSesion: 1,
            securityQuestions: {},
            mustChangePassword: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }),
          2000
        ).catch(() => null);
        if (docRef?.id) {
          resolvedUserId = docRef.id;
        }
      }
    } catch {
      // Fallback en caso de error de base de datos
    }
  }

  return {
    email: resolvedEmail,
    role: 'admin',
    userId: resolvedUserId,
    perfil: resolvedPerfil,
    modules: resolvedModules,
    versionDeSesion: resolvedVersion,
  };
}

async function writeRecoveredAdminSession(fallbackUserId: string) {
  const { writeSessionCookie } = await import('@/lib/auth/session-token');
  const identity = await resolvePrimaryAdminSessionIdentity(fallbackUserId);
  await writeSessionCookie({
    email: identity.email,
    role: identity.role,
    userId: identity.userId,
    perfil: identity.perfil,
    modules: identity.modules,
    versionDeSesion: identity.versionDeSesion,
    metodo: 'clave',
  });
}

async function syncPasswordToUsersCollection(newPassword: string): Promise<void> {
  if (!dbAdmin) return;
  try {
    const newHash = hashValue(newPassword);
    const adminEmails = getConfiguredAdminEmails();

    let updatedAny = false;
    for (const email of adminEmails) {
      const snap = await conTopeDeEspera(
        dbAdmin.collection('users').where('email', '==', email).limit(1).get(),
        3000
      ).catch(() => null);
      if (snap && !snap.empty) {
        await snap.docs[0].ref.update({
          passwordHash: newHash,
          mustChangePassword: false,
          updatedAt: new Date().toISOString(),
        }).catch(() => undefined);
        updatedAny = true;
      }
    }

    /**
     * ACA NO VA UN REPUESTO QUE LE CAMBIE LA CLAVE A TODOS LOS ADMINISTRADORES.
     *
     * Venia escrito asi: si ningun usuario coincidia por correo, le ponia ESTA MISMA clave
     * a los primeros cinco usuarios con rol de administrador. O sea que cambiar la clave de
     * uno **le cambiaba la clave a los otros sin que nadie se enterara**, y ademas les
     * sacaba el "tiene que cambiarla". Eso es entregarle la cuenta de uno a otro.
     *
     * La clave de una persona se sincroniza SOLO con su propia cuenta, por correo. Si no
     * hay ninguna cuenta con ese correo, se crea la del dueño (abajo) y nada mas.
     */

    // Si todavía no hay ningún usuario en `users`, crear el administrador por defecto
    if (!updatedAny) {
      const anyUserSnap = await conTopeDeEspera(
        dbAdmin.collection('users').limit(1).get(),
        3000
      ).catch(() => null);
      if (anyUserSnap && anyUserSnap.empty) {
        await dbAdmin.collection('users').add({
          email: DEFAULT_RECOVERY_EMAIL,
          passwordHash: newHash,
          role: 'admin',
          perfil: 'dueno',
          modules: ['all'],
          securityQuestions: {},
          mustChangePassword: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }).catch(() => undefined);
      }
    }
  } catch (err) {
    console.error('[simple-auth] Error syncing password to users collection:', err);
  }
}

function getResetRequestPatch(config: SimpleAuthConfig | null): { patch?: Partial<SimpleAuthConfig>; error?: string } {
  const now = Date.now();
  const lastRequest = config?.resetCodeRequestedAt ? new Date(config.resetCodeRequestedAt).getTime() : 0;
  if (Number.isFinite(lastRequest) && now - lastRequest < RESET_REQUEST_COOLDOWN_MS) {
    return { error: 'Espera un minuto antes de pedir otro codigo.' };
  }

  const windowStart = config?.resetCodeRequestWindowStart ? new Date(config.resetCodeRequestWindowStart).getTime() : 0;
  const isSameWindow = Number.isFinite(windowStart) && now - windowStart < RESET_REQUEST_WINDOW_MS;
  const currentCount = isSameWindow ? config?.resetCodeRequestCount || 0 : 0;
  if (currentCount >= RESET_REQUEST_WINDOW_LIMIT) {
    return { error: 'Ya se pidieron demasiados codigos en la ultima hora.' };
  }

  return {
    patch: {
      resetCodeRequestedAt: new Date(now).toISOString(),
      resetCodeRequestWindowStart: isSameWindow ? config?.resetCodeRequestWindowStart : new Date(now).toISOString(),
      resetCodeRequestCount: currentCount + 1,
    },
  };
}

async function getConnectedCompanyGoogleAccount() {
  const accounts = await readData<GoogleWorkspaceAccount[]>(GOOGLE_ACCOUNTS_FILE, []);
  const company = accounts.find((account) => account.kind === 'company');
  if (!company) return undefined;
  const fresh = await ensureFreshGoogleAccount(company).catch(() => undefined);
  if (fresh) {
    await writeData(
      GOOGLE_ACCOUNTS_FILE,
      accounts.map((account) => (account.id === fresh.id ? fresh : account))
    ).catch(() => undefined);
  }
  if (!fresh || fresh.status !== 'connected' || !fresh.accessToken) return undefined;
  return fresh;
}

async function getCompanyGoogleAccountStatus() {
  const accounts = await readData<GoogleWorkspaceAccount[]>(GOOGLE_ACCOUNTS_FILE, []);
  const company = accounts.find((account) => account.kind === 'company');
  if (!company) return getGoogleRecoveryAccountStatus(undefined, undefined);

  const fresh = await ensureFreshGoogleAccount(company).catch(() => undefined);
  if (fresh) {
    await writeData(
      GOOGLE_ACCOUNTS_FILE,
      accounts.map((account) => (account.id === fresh.id ? fresh : account))
    ).catch(() => undefined);
  }

  return getGoogleRecoveryAccountStatus(company, fresh);
}

async function sendSecurityEmail(to: string, code: string) {
  const account = await getConnectedCompanyGoogleAccount();
  if (!account) {
    return { sent: false, warning: 'Google Workspace no esta conectado. El codigo quedo generado, pero no se pudo enviar mail.' };
  }

  await sendGoogleGmailMessage(
    account,
    to,
    'AK Producciones - Codigo para recuperar acceso',
    `
      <div style="font-family:Arial,sans-serif;line-height:1.5;color:#111827">
        <h2 style="color:#b91c1c;margin-bottom:8px">Codigo de recuperacion AK</h2>
        <p>Usa este codigo para cambiar la contrasena de acceso a la app:</p>
        <p style="font-size:28px;font-weight:800;letter-spacing:4px">${code}</p>
        <p>El codigo vence en 15 minutos. Si no lo pediste vos, ignora este mensaje.</p>
      </div>
    `
  );
  return { sent: true };
}

async function verifyPassword(password: string): Promise<{ success: boolean; error?: string }> {
  try {
    // La puerta de emergencia va PRIMERO, a proposito: tiene que abrir aunque la
    // base este caida. Es la unica manera de entrar cuando Firestore no contesta.
    const envPassword = process.env.APP_PASSWORD;
    if (clavesIguales(password, envPassword)) {
      await clearLoginProtection();
      return { success: true };
    }

    // **Sin base no se puede comprobar ninguna contrasena, y hay que decirlo.**
    //
    // Antes se seguia de largo: `getAuthDoc()` devolvia null, ningun hash coincidia
    // y se terminaba contestando "Contrasena incorrecta". O sea que cuando la base
    // no contestaba, la app le decia al dueno que su clave estaba mal. Volvia a
    // probar —logico, creia haberse equivocado— y **a los cinco intentos el acceso
    // quedaba pausado quince minutos** por un problema que nunca fue suyo.
    //
    // Un fallo de la base no es un intento fallido: no se cuenta ni se castiga.
    if (!dbAdmin) {
      return {
        success: false,
        error: 'La base de datos no esta respondiendo. No es tu contrasena: espera un momento y volve a intentar.',
      };
    }

    const config = await conTopeDeEspera(getAuthDoc());

    const lockMessage = getActiveLockMessage(config?.loginLockedUntil, 'Hubo muchos intentos incorrectos. Espera');
    if (lockMessage) {
      return { success: false, error: lockMessage };
    }

    if (verifyHash(password, config?.passwordHash)) {
      await clearLoginProtection();
      return { success: true };
    }

    if (config?.password && password === config.password) {
      await ensurePasswordHash(config, password);
      await clearLoginProtection();
      return { success: true };
    }

    // Comprobación de respaldo: si no coincide con app-settings/auth, verificar si coincide
    // con algún usuario con rol de administrador en la colección `users`.
    if (dbAdmin) {
      try {
        const usersSnap = await conTopeDeEspera(
          dbAdmin.collection('users').where('role', '==', 'admin').limit(5).get(),
          3000
        ).catch(() => null);
        if (usersSnap && !usersSnap.empty) {
          for (const userDoc of usersSnap.docs) {
            const userData = userDoc.data();
            if (userData.activo === false || userData.perfil === 'auditor' || userData.role === 'auditor') {
              continue;
            }
            if (verifyHash(password, userData.passwordHash)) {
              await saveAuthConfig({
                passwordHash: userData.passwordHash || hashValue(password),
                password: '',
                failedLoginCount: 0,
                loginLockedUntil: '',
              });
              await clearLoginProtection();
              return { success: true };
            }
          }
        }
      } catch {
        // Si falla la consulta, continúa al registro de intento fallido
      }
    }

    return { success: false, error: await registerFailedLogin(config) };
  } catch (err) {
    console.error('[simple-auth] verifyPassword error:', err);
    // Un fallo de la base no es una clave equivocada, y no se cuenta como intento.
    if (laBaseNoContesto(err)) {
      return { success: false, error: AVISO_BASE_CAIDA };
    }
    return { success: false, error: 'No se pudo verificar el acceso. Intenta nuevamente.' };
  }
}

export async function loginWithPassword(
  password: string
): Promise<{ success: boolean; error?: string; diagnostico?: DiagnosticoAcceso }> {
  try {
    const result = await verifyPassword(password);
    if (!result.success) {
      // El diagnostico viaja dentro de esta respuesta, no como consulta aparte: asi
      // no queda una puerta que cualquiera pueda preguntar sin intentar entrar.
      return { ...result, diagnostico: await diagnosticarAcceso() };
    }
    const { writeSessionCookie } = await import('@/lib/auth/session-token');
    const identity = await resolvePrimaryAdminSessionIdentity('password-admin');
    await writeSessionCookie({
      email: identity.email,
      role: identity.role,
      userId: identity.userId,
      perfil: identity.perfil,
      modules: identity.modules,
      versionDeSesion: identity.versionDeSesion,
      metodo: 'clave',
    });
    return { success: true };
  } catch (err) {
    console.error('[simple-auth] loginWithPassword error:', err);
    return { success: false, error: 'Error al iniciar sesión.' };
  }
}

export async function changeAppPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const { esSesionDeAuditor } = await import('@/lib/auth/solo-lectura');
  if (await esSesionDeAuditor()) {
    return { success: false, error: 'El auditor no puede cambiar la clave maestra de la aplicación.' };
  }
  const verify = await verifyPassword(currentPassword);
  if (!verify.success) {
    return { success: false, error: 'La contraseña actual es incorrecta.' };
  }

  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return { success: false, error: passwordError };

  try {
    const result = await saveAuthConfig({
      passwordHash: hashValue(newPassword),
      password: '',
      resetCodeHash: '',
      resetCodeExpiresAt: '',
      failedLoginCount: 0,
      loginLockedUntil: '',
      recoveryFailedCount: 0,
      recoveryLockedUntil: '',
      passwordChangedAt: new Date().toISOString(),
    });
    if (result.success) {
      await syncPasswordToUsersCollection(newPassword);
    }
    return result;
  } catch (err) {
    console.error('[simple-auth] changeAppPassword error:', err);
    return { success: false, error: 'Error al cambiar la contraseña.' };
  }
}

export async function saveSecurityRecoverySettings(input: {
  currentPassword: string;
  recoveryEmail: string;
  questions: Record<SecurityQuestionKey, { question: string; answer: string }>;
}): Promise<{ success: boolean; error?: string }> {
  const { esSesionDeAuditor } = await import('@/lib/auth/solo-lectura');
  if (await esSesionDeAuditor()) {
    return { success: false, error: 'El auditor no puede modificar la recuperación de seguridad.' };
  }
  const verify = await verifyPassword(input.currentPassword);
  if (!verify.success) return { success: false, error: 'La contraseña actual es incorrecta.' };

  const recoveryEmail = normalizeEmail(input.recoveryEmail);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recoveryEmail)) {
    return { success: false, error: 'El mail de recuperacion no es valido.' };
  }

  const questions = input.questions;
  const entries = (['q1', 'q2', 'q3'] as const).map((key) => [key, questions[key]] as const);
  if (entries.some(([, item]) => !item.question.trim() || !item.answer.trim())) {
    return { success: false, error: 'Completa las 3 preguntas y sus respuestas.' };
  }

  return saveAuthConfig({
    recoveryEmail,
    recoveryUpdatedAt: new Date().toISOString(),
    recoveryFailedCount: 0,
    recoveryLockedUntil: '',
    securityQuestions: {
      q1: { question: questions.q1.question.trim(), answerHash: hashValue(normalizeAnswer(questions.q1.answer)) },
      q2: { question: questions.q2.question.trim(), answerHash: hashValue(normalizeAnswer(questions.q2.answer)) },
      q3: { question: questions.q3.question.trim(), answerHash: hashValue(normalizeAnswer(questions.q3.answer)) },
    },
  });
}

export async function generateBackupRecoveryCodes(currentPassword: string): Promise<{ success: boolean; codes?: string[]; error?: string }> {
  const { esSesionDeAuditor } = await import('@/lib/auth/solo-lectura');
  if (await esSesionDeAuditor()) {
    return { success: false, error: 'El auditor no puede generar códigos de recuperación.' };
  }
  const verify = await verifyPassword(currentPassword);
  if (!verify.success) return { success: false, error: 'La contrasena actual es incorrecta.' };

  const now = new Date().toISOString();
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, createBackupCode);
  const backupCodes = codes.map((code) => ({
    hash: hashValue(normalizeBackupCode(code)),
    createdAt: now,
  }));

  const result = await saveAuthConfig({
    backupCodes,
    recoveryUpdatedAt: now,
    recoveryFailedCount: 0,
    recoveryLockedUntil: '',
  });

  if (!result.success) {
    return { success: false, error: result.error || 'No se pudieron generar los codigos.' };
  }

  return { success: true, codes };
}

export async function getPublicSecurityRecoveryStatus(): Promise<{
  hasRecoveryEmail: boolean;
  hasSecurityQuestions: boolean;
  hasBackupCodes: boolean;
  backupCodeCount: number;
  gmailConnected: boolean;
  gmailAccountHint?: string;
  gmailWarning?: string;
  recoveryEmailHint?: string;
  questions?: Record<SecurityQuestionKey, string>;
}> {
  const config = await getAuthDoc().catch(() => null);
  const email = getRecoveryEmail(config);
  const gmail = await getCompanyGoogleAccountStatus().catch(() => ({
    connected: false,
    email: undefined,
    reason: 'No se pudo verificar la conexion con Gmail.',
  }));
  const sq = config?.securityQuestions || {};
  const mask = email ? email.replace(/^(.{2}).*(@.*)$/, '$1***$2') : undefined;
  const gmailMask = gmail.email ? gmail.email.replace(/^(.{2}).*(@.*)$/, '$1***$2') : undefined;
  const hasSecurityQuestions = Boolean(sq.q1?.question && sq.q2?.question && sq.q3?.question);
  const backupCodeCount = (config?.backupCodes || []).filter((code) => !code.usedAt).length;

  return {
    hasRecoveryEmail: Boolean(email),
    hasSecurityQuestions,
    hasBackupCodes: backupCodeCount > 0,
    backupCodeCount,
    gmailConnected: gmail.connected,
    gmailAccountHint: gmailMask,
    gmailWarning: gmail.connected ? undefined : gmail.reason,
    recoveryEmailHint: mask,
    questions: hasSecurityQuestions
      ? {
          q1: sq.q1!.question,
          q2: sq.q2!.question,
          q3: sq.q3!.question,
        }
      : undefined,
  };
}

export async function requestPasswordResetEmail(): Promise<{ success: boolean; sent?: boolean; warning?: string; error?: string }> {
  try {
    const config = await getAuthDoc();
    const recoveryEmail = getRecoveryEmail(config);
    if (!recoveryEmail) {
      return { success: false, error: 'No hay mail de recuperacion configurado. Entra con codigo de respaldo o preguntas y configura un mail en Ajustes > Cuenta.' };
    }

    const rateLimit = getResetRequestPatch(config);
    if (rateLimit.error) return { success: false, error: rateLimit.error };

    const gmail = await getCompanyGoogleAccountStatus();
    if (!gmail.connected) {
      return {
        success: false,
        error: `${gmail.reason || 'Gmail no está conectado.'} Podés usar "Verificar con Google", "Código de Respaldo" o "Preguntas de Seguridad" para recuperar el acceso al instante.`,
      };
    }

    const code = createResetCode();
    const saveResult = await saveAuthConfig({
      resetCodeHash: hashValue(code),
      resetCodeExpiresAt: new Date(Date.now() + RESET_CODE_TTL_MS).toISOString(),
      ...rateLimit.patch,
    });
    if (!saveResult.success) {
      return { success: false, error: saveResult.error || 'No se pudo guardar el codigo de recuperacion.' };
    }

    const mail = await sendSecurityEmail(recoveryEmail, code);
    if (!mail.sent) {
      // El codigo se guarda ANTES de mandarlo, porque el mail que sale tiene que coincidir
      // con lo guardado. Si el mail no salio, ese codigo **no lo recibio nadie** y quedaba
      // valido quince minutos: un codigo vivo que nadie pidio y que nadie puede usar, con
      // el intento igual consumido. Se borra.
      await saveAuthConfig({ resetCodeHash: '', resetCodeExpiresAt: '' }).catch(() => undefined);
      return {
        success: false,
        error: mail.warning || 'No se pudo enviar el codigo por Gmail. Reconecta Google Workspace e intenta nuevamente.',
      };
    }
    return { success: true, sent: true };
  } catch (err) {
    console.error('[simple-auth] requestPasswordResetEmail error:', err);
    return { success: false, error: 'No se pudo generar el codigo de recuperacion.' };
  }
}

export async function verifyResetCode(code: string): Promise<{ success: boolean; error?: string }> {
  let config: SimpleAuthConfig | null;
  try {
    config = await getAuthDoc();
  } catch {
    return { success: false, error: 'No pudimos verificar el acceso ahora. Probá en unos minutos.' };
  }
  const recoveryLock = getActiveLockMessage(config?.recoveryLockedUntil, 'Hubo muchos intentos de recuperacion. Espera');
  if (recoveryLock) return { success: false, error: recoveryLock };

  if (!config?.resetCodeHash || !config.resetCodeExpiresAt) {
    return { success: false, error: 'No hay codigo de recuperacion activo.' };
  }
  if (new Date(config.resetCodeExpiresAt).getTime() < Date.now()) {
    return { success: false, error: 'El codigo vencio. Pedi uno nuevo.' };
  }
  if (!verifyHash(code.trim(), config.resetCodeHash)) {
    return { success: false, error: await registerFailedRecovery(config) };
  }

  return { success: true };
}

export async function resetPasswordWithCode(code: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
  let config: SimpleAuthConfig | null;
  try {
    config = await getAuthDoc();
  } catch {
    return { success: false, error: 'No pudimos verificar el acceso ahora. Probá en unos minutos.' };
  }
  const recoveryLock = getActiveLockMessage(config?.recoveryLockedUntil, 'Hubo muchos intentos de recuperacion. Espera');
  if (recoveryLock) return { success: false, error: recoveryLock };

  if (!config?.resetCodeHash || !config.resetCodeExpiresAt) {
    return { success: false, error: 'No hay codigo de recuperacion activo.' };
  }
  if (new Date(config.resetCodeExpiresAt).getTime() < Date.now()) {
    return { success: false, error: 'El codigo vencio. Pedi uno nuevo.' };
  }
  if (!verifyHash(code.trim(), config.resetCodeHash)) {
    return { success: false, error: await registerFailedRecovery(config) };
  }

  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return { success: false, error: passwordError };

  const result = await clearRecoveryProtection({
    passwordHash: hashValue(newPassword),
    password: '',
    resetCodeHash: '',
    resetCodeExpiresAt: '',
    failedLoginCount: 0,
    loginLockedUntil: '',
    passwordChangedAt: new Date().toISOString(),
  });

  if (!result.success) return { success: false, error: result.error };
  await syncPasswordToUsersCollection(newPassword);
  await writeRecoveredAdminSession('recovery-email-code');
  return { success: true };
}

export async function resetPasswordWithSecurityAnswers(input: {
  answers: Record<SecurityQuestionKey, string>;
  newPassword: string;
}): Promise<{ success: boolean; error?: string }> {
  let config: SimpleAuthConfig | null;
  try {
    config = await getAuthDoc();
  } catch {
    return { success: false, error: 'No pudimos verificar el acceso ahora. Probá en unos minutos.' };
  }
  const recoveryLock = getActiveLockMessage(config?.recoveryLockedUntil, 'Hubo muchos intentos de recuperacion. Espera');
  if (recoveryLock) return { success: false, error: recoveryLock };

  const sq = config?.securityQuestions || {};
  if (!sq.q1?.answerHash || !sq.q2?.answerHash || !sq.q3?.answerHash) {
    return { success: false, error: 'No hay preguntas de seguridad configuradas.' };
  }
  const valid =
    verifyHash(normalizeAnswer(input.answers.q1), sq.q1.answerHash) &&
    verifyHash(normalizeAnswer(input.answers.q2), sq.q2.answerHash) &&
    verifyHash(normalizeAnswer(input.answers.q3), sq.q3.answerHash);

  if (!valid) return { success: false, error: await registerFailedRecovery(config) };

  const passwordError = validateNewPassword(input.newPassword);
  if (passwordError) return { success: false, error: passwordError };

  const result = await clearRecoveryProtection({
    passwordHash: hashValue(input.newPassword),
    password: '',
    resetCodeHash: '',
    resetCodeExpiresAt: '',
    failedLoginCount: 0,
    loginLockedUntil: '',
    passwordChangedAt: new Date().toISOString(),
  });

  if (!result.success) return { success: false, error: result.error };
  await syncPasswordToUsersCollection(input.newPassword);
  await writeRecoveredAdminSession('recovery-security-questions');
  return { success: true };
}

export async function resetPasswordWithRecoveryCode(
  recoveryCode: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  let config: SimpleAuthConfig | null;
  try {
    config = await getAuthDoc();
  } catch {
    return { success: false, error: 'No pudimos verificar el acceso ahora. Probá en unos minutos.' };
  }
  const recoveryLock = getActiveLockMessage(config?.recoveryLockedUntil, 'Hubo muchos intentos de recuperacion. Espera');
  if (recoveryLock) return { success: false, error: recoveryLock };

  const normalizedCode = normalizeBackupCode(recoveryCode);
  if (!normalizedCode) {
    return { success: false, error: 'Ingresa un codigo de respaldo.' };
  }

  const backupCodes = config?.backupCodes || [];
  const matchIndex = backupCodes.findIndex((item) => !item.usedAt && verifyHash(normalizedCode, item.hash));
  if (matchIndex < 0) {
    return { success: false, error: await registerFailedRecovery(config) };
  }

  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return { success: false, error: passwordError };

  const now = new Date().toISOString();
  const updatedCodes = backupCodes.map((item, index) => (
    index === matchIndex ? { ...item, usedAt: now } : item
  ));

  const result = await clearRecoveryProtection({
    passwordHash: hashValue(newPassword),
    password: '',
    backupCodes: updatedCodes,
    resetCodeHash: '',
    resetCodeExpiresAt: '',
    failedLoginCount: 0,
    loginLockedUntil: '',
    passwordChangedAt: now,
  });

  if (!result.success) return { success: false, error: result.error };
  await syncPasswordToUsersCollection(newPassword);
  await writeRecoveredAdminSession('recovery-backup-code');
  return { success: true };
}

export async function loginWithGoogleIdToken(idToken: string): Promise<{ success: boolean; error?: string }> {
  try {
    if (!idToken) return { success: false, error: 'Google no devolvio una credencial valida.' };
    const decodedToken = await verifyIdToken(idToken);
    const normalizedEmail = decodedToken?.email?.trim().toLowerCase() || '';
    const storedUserSnapshot = dbAdmin && normalizedEmail
      ? await dbAdmin.collection('users').where('email', '==', normalizedEmail).limit(1).get()
      : null;
    const storedUserDoc = storedUserSnapshot && !storedUserSnapshot.empty
      ? storedUserSnapshot.docs[0]
      : null;
    const storedUser = storedUserDoc?.data();
    if (storedUser && (storedUser.activo === false || Boolean(storedUser.cerradoEl))) {
      return { success: false, error: 'Esta cuenta se encuentra inactiva o cerrada. Contactá al administrador.' };
    }
    const allowedEmails = parseAllowedGoogleEmails(
      process.env.AUTH_ALLOWED_EMAILS || process.env.NEXT_PUBLIC_AUTH_ALLOWED_EMAILS
    );
    const authConfig = await getAuthDoc().catch(() => null);
    if (authConfig?.recoveryEmail) {
      allowedEmails.add(normalizeEmail(authConfig.recoveryEmail));
    }
    if (storedUserDoc && normalizedEmail && !allowedEmails.has(normalizedEmail)) {
      allowedEmails.add(normalizedEmail);
    }
    const validation = validateGoogleIdentityClaims(
      decodedToken,
      allowedEmails
    );
    if (!validation.success) return validation;

    let cuentaCreada = storedUserDoc?.id;
    if (!storedUserDoc && dbAdmin && normalizedEmail) {
      try {
        const nueva = await dbAdmin.collection('users').add({
          email: normalizedEmail,
          role: 'admin',
          perfil: 'dueno',
          modules: ['all'],
          securityQuestions: {},
          creadaPor: 'ingreso-con-google',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        cuentaCreada = nueva.id;
      } catch (errorAlCrear) {
        // Si no se puede crear, no se corta la entrada: la persona igual pasa.
        console.error('[simple-auth] no se pudo crear la cuenta de usuario:', errorAlCrear);
      }
    }

    if (storedUser?.perfil !== undefined && storedUser?.perfil !== null && (storedUser.perfil as string) !== '') {
      if (!esPerfilValido(storedUser.perfil)) {
        return {
          success: false,
          error: 'Tu usuario tiene un perfil que no existe. Pedile al dueño que lo corrija.',
        };
      }
    }
    const perfil = storedUser?.perfil ? storedUser.perfil : perfilDesdeRolViejo(storedUser?.role);
    const { writeSessionCookie } = await import('@/lib/auth/session-token');
    await writeSessionCookie({
      email: decodedToken?.email ?? 'google-user@akproducciones.com',
      role: storedUser?.role || 'admin',
      userId: cuentaCreada || decodedToken?.uid || 'google-uid',
      perfil,
      modules: Array.isArray(storedUser?.modules) ? storedUser.modules : ['all'],
      versionDeSesion: typeof storedUser?.versionDeSesion === 'number' ? storedUser.versionDeSesion : 1,
      metodo: 'google',
    });
    await clearLoginProtection();
    return { success: true };
  } catch (err) {
    console.error('[simple-auth] loginWithGoogleIdToken error:', err);
    return { success: false, error: 'Error al iniciar sesion con Google.' };
  }
}

export async function resetPasswordWithGoogleIdToken(
  idToken: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return { success: false, error: passwordError };

  try {
    if (!idToken) return { success: false, error: 'Google no devolvio una credencial valida.' };
    const decodedToken = await verifyIdToken(idToken);
    const allowedEmails = parseAllowedGoogleEmails(
      process.env.AUTH_ALLOWED_EMAILS || process.env.NEXT_PUBLIC_AUTH_ALLOWED_EMAILS
    );
    const authConfig = await getAuthDoc().catch(() => null);
    if (authConfig?.recoveryEmail) {
      allowedEmails.add(normalizeEmail(authConfig.recoveryEmail));
    }
    const validation = validateGoogleIdentityClaims(
      decodedToken,
      allowedEmails,
      { maxAuthAgeSeconds: GOOGLE_RECOVERY_MAX_AUTH_AGE_SECONDS }
    );
    if (!validation.success) return validation;

    const result = await clearRecoveryProtection({
      passwordHash: hashValue(newPassword),
      password: '',
      resetCodeHash: '',
      resetCodeExpiresAt: '',
      failedLoginCount: 0,
      loginLockedUntil: '',
      passwordChangedAt: new Date().toISOString(),
    });
    if (!result.success) return { success: false, error: result.error };

    await syncPasswordToUsersCollection(newPassword);

    const { writeSessionCookie } = await import('@/lib/auth/session-token');
    await writeSessionCookie({
      email: decodedToken?.email ?? 'google-user@akproducciones.com',
      role: 'admin',
      userId: decodedToken?.uid ?? 'google-uid',
      metodo: 'google',
    });
    return { success: true };
  } catch (err) {
    console.error('[simple-auth] resetPasswordWithGoogleIdToken error:', err);
    return { success: false, error: 'No se pudo recuperar el acceso con Google.' };
  }
}


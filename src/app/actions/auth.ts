'use server';

import { enforcePublicRateLimit } from '@/lib/commercial/public-rate-limit';
import { clavesIguales } from '@/lib/security/claves-iguales';

// src/app/actions/auth.ts
// Server actions for the custom authentication system.
// Passwords are hashed with scrypt (salt:hash format).
// Security question answers are hashed the same way.

import crypto from 'crypto';
import { dbAdmin } from '@/lib/firebase/server';
import { verifySession, writeSessionCookie, registrarAuditorCortado, limpiarAuditorCortado } from '@/lib/auth/session-token';
import { readData, writeData } from '@/lib/data-service';
import { esAdministrador, esPerfilValido, perfilDe, perfilDesdeRolViejo, puede, PERMISOS, type Perfil } from '@/lib/auth/perfiles';

import { requireAppSession, requireSession, invalidateUserSessionCache } from '@/lib/auth/require-session';
import { AsyncMutex } from '@/lib/mutex';

const usersMutex = new AsyncMutex();
import { diagnosticarAcceso, type DiagnosticoAcceso } from '@/lib/auth/diagnostico-acceso';
// ── Constants ──────────────────────────────────────────────────────────────

const SCRYPT_SALT_LEN = 16;
const SCRYPT_KEY_LEN = 64;

/**
 * Cuanto se espera a la base de datos antes de dar la respuesta por perdida.
 *
 * **Paso de verdad: el dueno no pudo entrar a su app y el boton parecia no hacer nada.**
 * Probado con un navegador de verdad: al tocar "Ingresar", la pantalla se quedaba
 * **veinticinco segundos** diciendo "Ingresando...", y recien ahi contestaba "Error al
 * iniciar sesion. Intenta de nuevo." Nadie espera veinticinco segundos: se toca de nuevo,
 * se cierra, se concluye que el boton esta roto.
 *
 * El problema no era la clave ni el boton: la consulta a la base **quedaba colgada**. Sin
 * tope propio se arrastraba hasta el limite del navegador.
 *
 * Ocho segundos alcanzan de sobra: una consulta que anda contesta en menos de uno, incluso
 * con el servidor recien despierto. Si a los ocho no contesto, no va a contestar.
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

/** Corre la consulta contra el reloj. Si la base no contesta a tiempo, se dice. */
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

/**
 * El unico mensaje que se muestra cuando la base no contesta.
 *
 * Antes decia "Error al iniciar sesion. Intenta de nuevo.", que no dice nada: el dueno
 * leia eso y creia haberse equivocado de clave. **Una pantalla no afirma algo que no
 * comprobo**, y menos si eso manda a la persona a buscar un error que no cometio.
 */

async function registrarIngresoClaveMaestra(email: string, origen: string) {
  try {
    const fecha = new Date().toISOString();
    if (dbAdmin) {
      await dbAdmin.collection('registro_clave_maestra').add({
        fecha,
        origen,
        email,
      }).catch(() => undefined);
    }
    const { createNotification } = await import('./notifications');
    const { NOTIFICATION_INTERNAL_TOKEN } = await import('@/lib/notifications/internal-token');
    // no-mira-el-resultado: el aviso de clave maestra es secundario y no debe interrumpir el login si falla
    await createNotification({
      titulo: 'Seguridad',
      mensaje: 'Se entró con la clave maestra.',
      tipo: 'alerta',
      rolDestino: 'dueno',
    }, NOTIFICATION_INTERNAL_TOKEN).catch(() => undefined);
  } catch (err) {
    console.warn('[auth] Error al registrar ingreso con clave maestra:', err);
  }
}

const AVISO_BASE_CAIDA =
  'No se pudo conectar con la base de datos. No es tu clave: espera un momento y volve a intentar.';

// ── Helpers ────────────────────────────────────────────────────────────────

/**
 * Hashes a value using scrypt with a random salt.
 * Output format: "scrypt:<salt_hex>:<hash_hex>"
 */
function hashValue(value: string): string {
  const salt = crypto.randomBytes(SCRYPT_SALT_LEN).toString('hex');
  const hash = crypto.scryptSync(value, salt, SCRYPT_KEY_LEN).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

/**
 * Verifies a plain-text value against a stored hash.
 * Supports both:
 *   - New format: "scrypt:<salt>:<hash>"
 *   - Legacy format: plain SHA-256 hex (for any records created before migration)
 */
function verifyValue(value: string, stored: string | undefined | null): boolean {
  if (!stored || typeof stored !== 'string') return false;
  if (stored.startsWith('scrypt:')) {
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, hash] = parts;
    try {
      const derived = crypto.scryptSync(value, salt, SCRYPT_KEY_LEN).toString('hex');
      return crypto.timingSafeEqual(Buffer.from(derived), Buffer.from(hash));
    } catch {
      return false;
    }
  }
  // Legacy SHA-256 fallback (no salt) for existing records.
  const legacyHash = crypto.createHash('sha256').update(value).digest('hex');
  return legacyHash === stored;
}

function normalizeAnswer(answer: string): string {
  return answer.trim().toLowerCase();
}

async function getAuthSettingsDoc(): Promise<Record<string, any> | null> {
  if (!dbAdmin) return null;
  try {
    const col = dbAdmin.collection('app-settings');
    if (typeof col?.doc !== 'function') return null;
    const doc = await conTopeDeEspera(col.doc('auth').get(), 3000).catch(() => null);
    return doc?.exists ? (doc.data() as Record<string, any>) : null;
  } catch {
    return null;
  }
}

async function saveAuthSettingsDoc(data: Record<string, any>): Promise<void> {
  if (!dbAdmin) return;
  try {
    const col = dbAdmin.collection('app-settings');
    if (typeof col?.doc !== 'function') return;
    await conTopeDeEspera(col.doc('auth').set(data, { merge: true }), 2000).catch(() => undefined);
  } catch {
    // ignorar fallo de sincronización secundaria
  }
}

// ── Types ──────────────────────────────────────────────────────────────────

export interface SecurityQuestion {
  question: string;
  answer: string; // stored as scrypt:<salt>:<hash>
}

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: 'admin' | 'user';
  /** Perfil que decide a que entra. Ver `lib/auth/perfiles`. */
  perfil?: Perfil;
  modules: string[];
  securityQuestions: {
    q1?: SecurityQuestion;
    q2?: SecurityQuestion;
    q3?: SecurityQuestion;
  };
  mustChangePassword?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicUserRecord {
  id: string;
  email: string;
  role: 'admin' | 'user';
  perfil?: Perfil;
  modules: string[];
  mustChangePassword?: boolean;
  hasSecurityQuestions: boolean;
  createdAt: string;
}

// ── Admin bootstrap ────────────────────────────────────────────────────────

/**
 * Creates the default admin account if no users exist yet in Firestore.
 * Called on every login attempt so it triggers automatically on first use.
 */
// PUBLICA A PROPOSITO: la llama el propio ingreso, antes de que exista sesion.
// No pide cuenta porque todavia no hay ninguna: si ya hay usuarios se va enseguida,
// y para crear el primer administrador necesita la contrasena inicial del entorno.
export async function initializeAdminIfNeeded(): Promise<void> {
  if (!dbAdmin) return;

  try {
    const snapshot = await dbAdmin.collection('users').limit(1).get();
    if (!snapshot.empty) return;

    // Verificar si ya existe contraseña configurada en app-settings/auth
    const authData = await getAuthSettingsDoc();

    const adminEmail =
      process.env.NEXT_PUBLIC_AUTH_ALLOWED_EMAILS?.split(',')[0]?.trim().toLowerCase() ||
      (authData?.recoveryEmail ? normalizeAnswer(authData.recoveryEmail) : null) ||
      'akproduccionessalto@gmail.com';

    if (authData?.passwordHash || authData?.password) {
      await dbAdmin.collection('users').add({
        email: adminEmail,
        passwordHash: authData.passwordHash || hashValue(authData.password!),
        role: 'admin',
        perfil: 'dueno',
              modules: ['all'],
              versionDeSesion: 1,
              securityQuestions: {},
        mustChangePassword: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    const initialPassword =
      process.env.AK_INITIAL_ADMIN_PASSWORD?.trim() ||
      process.env.APP_PASSWORD?.trim();
    if (!initialPassword || initialPassword.length < 10) {
      console.error('[auth] AK_INITIAL_ADMIN_PASSWORD or APP_PASSWORD is required to bootstrap the first admin securely.');
      return;
    }

    await dbAdmin.collection('users').add({
      email: adminEmail,
      passwordHash: hashValue(initialPassword),
      role: 'admin',
      perfil: 'dueno',
              modules: ['all'],
              versionDeSesion: 1,
              securityQuestions: {},
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[auth] initializeAdminIfNeeded error:', err);
  }
}

// ── Login ──────────────────────────────────────────────────────────────────

export interface LoginResult {
  success: boolean;
  /**
   * Cuando el intento falla, la app averigua sola cual de cuatro problemas fue y lo
   * explica en criollo. Viaja dentro de esta respuesta y no como consulta aparte: asi
   * no queda una puerta abierta que cualquiera pueda preguntar sin intentar entrar.
   */
  diagnostico?: DiagnosticoAcceso;
  user?: {
    id: string;
    email: string;
    role: 'admin' | 'user';
    modules: string[];
    mustChangePassword?: boolean;
  };
  error?: string;
}

export async function loginUser(
  email: string,
  password: string
): Promise<LoginResult> {
  /**
   * TOPE DE INTENTOS. Sin esto se podian probar contrasenas para siempre.
   *
   * La pantalla de ingreso no tenia ningun limite: alguien podia dejar una maquina
   * probando claves toda la noche contra el correo del dueno -que esta publicado en
   * la web- hasta acertar. Con diez por minuto una persona entra tranquila y una
   * maquina no llega a ningun lado.
   *
   * Se cuenta por correo Y por quien llama, asi un intento masivo desde un solo lado
   * no deja afuera al dueno.
   */
  try {
    await enforcePublicRateLimit({
      scope: 'ingreso',
      identity: email.trim().toLowerCase(),
      limit: 10,
      windowMs: 60_000,
    });
  } catch {
    return {
      success: false,
      error: 'Demasiados intentos seguidos. Esperá un minuto y volvé a probar.',
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const envPassword = process.env.APP_PASSWORD;
  const isMasterPassword = clavesIguales(password, envPassword);
  const allowedAdminEmails = new Set(
    (process.env.NEXT_PUBLIC_AUTH_ALLOWED_EMAILS || 'akproduccionessalto@gmail.com')
      .split(',')
      .map((e) => e.trim().toLowerCase())
  );

  // La puerta de emergencia con contraseña maestra y correo autorizado funciona
  // siempre, incluso si la base no contesta o no tiene usuarios creados aún.
  if (isMasterPassword && allowedAdminEmails.has(normalizedEmail)) {
    await registrarIngresoClaveMaestra(normalizedEmail, 'emergencia_bootstrap');
    let bootstrapUserId = `rescue-admin-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`;
    let bootstrapPerfil: Perfil = 'dueno';
    let bootstrapModules: string[] = ['all'];
    let bootstrapVersionDeSesion = 1;
    if (dbAdmin) {
      try {
        const snap = await conTopeDeEspera(
          dbAdmin
            .collection('users')
            .where('email', '==', normalizedEmail)
            .limit(1)
            .get(),
          1000
        ).catch(() => null);

        if (snap && !snap.empty) {
          const existingDoc = snap.docs[0];
          const existingData = typeof existingDoc.data === 'function' ? existingDoc.data() || {} : {};
          bootstrapUserId = existingDoc.id;
          if (existingData.perfil !== 'auditor' && esPerfilValido(existingData.perfil)) {
            bootstrapPerfil = existingData.perfil;
          }
          if (Array.isArray(existingData.modules) && existingData.modules.length > 0) {
            bootstrapModules = existingData.modules;
          }
          if (typeof existingData.versionDeSesion === 'number') {
            bootstrapVersionDeSesion = existingData.versionDeSesion;
          }
        } else if (snap && snap.empty) {
          const docRef = await conTopeDeEspera(
            dbAdmin.collection('users').add({
              email: normalizedEmail,
              passwordHash: hashValue(password),
              role: 'admin',
              perfil: 'dueno',
              modules: ['all'],
              versionDeSesion: 1,
              securityQuestions: {},
              mustChangePassword: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }),
            1000
          ).catch(() => null);
          if (docRef?.id) {
            bootstrapUserId = docRef.id;
          }
        }
      } catch {
        // En caso de fallo o timeout de Firestore, continúa de todas formas con el rescate
      }
    }

    try {
      await writeSessionCookie({
        email: normalizedEmail,
        role: 'admin',
        userId: bootstrapUserId,
        perfil: bootstrapPerfil,
        modules: bootstrapModules,
        versionDeSesion: bootstrapVersionDeSesion,
        metodo: 'clave',
      });
    } catch (cookieError) {
      return {
        success: false,
        error: 'No se pudo crear la cookie de sesión segura en el servidor.',
        diagnostico: await diagnosticarAcceso().catch(() => undefined),
      };
    }

    return {
      success: true,
      user: {
        id: bootstrapUserId,
        email: normalizedEmail,
        role: 'admin',
        modules: ['all'],
      },
    };
  }

  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  // Auto-create admin on first use.
  await conTopeDeEspera(initializeAdminIfNeeded(), 3000).catch(() => undefined);

  try {
    const snapshot = await conTopeDeEspera(
      dbAdmin
        .collection('users')
        .where('email', '==', normalizedEmail)
        .limit(1)
        .get()
    );

    if (snapshot.empty) {
      // Si no está en `users`, verificar si es un correo administrador y coincide con `app-settings/auth`
      const authData = await getAuthSettingsDoc();

      const isAllowedAdminEmail =
        allowedAdminEmails.has(normalizedEmail) ||
        (authData?.recoveryEmail && normalizeAnswer(authData.recoveryEmail) === normalizedEmail);

      if (isAllowedAdminEmail && authData) {
        const matchesAuthDoc =
          (authData.passwordHash && verifyValue(password, authData.passwordHash)) ||
          (authData.password && authData.password === password);

        if (matchesAuthDoc) {
          const newDocRef = await conTopeDeEspera(
            dbAdmin.collection('users').add({
              email: normalizedEmail,
              passwordHash: authData.passwordHash || hashValue(password),
              role: 'admin',
              perfil: 'dueno',
              modules: ['all'],
              versionDeSesion: 1,
              securityQuestions: {},
              mustChangePassword: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }),
            3000
          ).catch(() => null);

          const userId = newDocRef?.id || `admin-${normalizedEmail.replace(/[^a-z0-9]/g, '_')}`;

          await writeSessionCookie({
            email: normalizedEmail,
            role: 'admin',
            userId,
            perfil: 'dueno',
        modules: ['all'],
        versionDeSesion: 1,
        metodo: 'clave',
      });

          return {
            success: true,
            user: {
              id: userId,
              email: normalizedEmail,
              role: 'admin',
              modules: ['all'],
            },
          };
        }
      }

      const hayAlgunUsuario = await conTopeDeEspera(dbAdmin.collection('users').limit(1).get());
      if (hayAlgunUsuario.empty && !authData?.passwordHash && !authData?.password) {
        return {
          success: false,
          error: 'La app todavia no tiene ninguna cuenta creada. No es tu clave: hay que crear el primer usuario.',
        };
      }
      return {
        success: false,
        error: 'Correo o contraseña incorrectos.',
        diagnostico: await diagnosticarAcceso(),
      };
    }

    const doc = snapshot.docs[0];
    let data = doc.data();

    // 12/11/2026: abrir el acceso del auditor con el correo de una cuenta del equipo la convertía en auditor
    // (ya no pasa: `abrirAccesoAuditor` lo rechaza). Las cuentas que quedaron así vuelven a ser del dueño
    // SÓLO con la clave del dueño (la guardada en app-settings/auth o la maestra), nunca con la clave del auditor.
    if (esCuentaDelEquipoConvertidaEnAuditor(data)) {
      const authData = await getAuthSettingsDoc();
      const conLaClaveDelDuenio =
        isMasterPassword ||
        Boolean(
          authData &&
            ((authData.passwordHash && verifyValue(password, authData.passwordHash)) ||
              (authData.password && authData.password === password)),
        );
      if (conLaClaveDelDuenio) {
        const versionAnterior = typeof data.versionDeSesion === 'number' ? data.versionDeSesion : 1;
        const reparado = {
          perfil: 'dueno',
          role: 'admin',
          modules: ['all'],
          activo: true,
          cerradoEl: null,
          abiertoEl: null,
          passwordHash: authData?.passwordHash || hashValue(password),
          mustChangePassword: false,
          // La sesión que haya abierto el auditor con esta cuenta deja de valer.
          versionDeSesion: versionAnterior + 1,
          reparadaDeAuditorEl: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        await doc.ref.update(reparado);
        data = { ...data, ...reparado };
        invalidateUserSessionCache(doc.id);
      }
    }

    // El auditor inactivo o cerrado no puede ingresar (Orden 276)
    if (data.perfil === 'auditor' || data.role === 'auditor') {
      if (data.activo === false || Boolean(data.cerradoEl)) {
        return {
          success: false,
          error: 'El acceso de auditor está cerrado. El dueño debe volver a abrirlo.',
        };
      }
    }

    let isPasswordValid =
      verifyValue(password, data.passwordHash) ||
      (isMasterPassword && (data.role === 'admin' || allowedAdminEmails.has(normalizedEmail)));

    // Si la contraseña en `users` no coincide, pero es un administrador,
    // comprobar si se actualizó en `app-settings/auth` (por ejemplo tras recuperación)
    if (!isPasswordValid && (data.role === 'admin' || allowedAdminEmails.has(normalizedEmail))) {
      const authData = await getAuthSettingsDoc();
      if (authData) {
        const matchesAuthDoc =
          (authData.passwordHash && verifyValue(password, authData.passwordHash)) ||
          (authData.password && authData.password === password);
        if (matchesAuthDoc) {
          isPasswordValid = true;
          // Sincronizar hacia `users` para que la próxima vez no requiera esta comprobación
          await doc.ref.update({
            passwordHash: authData.passwordHash || hashValue(password),
            mustChangePassword: false,
            updatedAt: new Date().toISOString(),
          }).catch(() => undefined);
        }
      }
    }

    if (!isPasswordValid) {
      return {
        success: false,
        error: 'Correo o contraseña incorrectos.',
        diagnostico: await diagnosticarAcceso(),
      };
    }

    // Si fue validada correctamente, asegurar que app-settings/auth también esté sincronizado
    if (allowedAdminEmails.has(normalizedEmail) || (allowedAdminEmails.size === 0 && data.role === 'admin')) {
      saveAuthSettingsDoc({
        passwordHash: data.passwordHash || hashValue(password),
        password: '',
        updatedAt: new Date().toISOString(),
      }).catch(() => undefined);
    }

    const user: NonNullable<LoginResult['user']> = {
      id: doc.id,
      email: data.email,
      role: data.role,
      modules: Array.isArray(data.modules) ? data.modules : [],
      mustChangePassword: data.mustChangePassword ?? false,
    };

    const userDoc = data;
    await writeSessionCookie({
      email: user.email,
      role: user.role,
      userId: user.id,
      // Las cuentas viejas no tienen perfil guardado: se deduce del rol para que
      // nadie quede afuera de lo que ya usaba.
      perfil: esPerfilValido(data.perfil) ? data.perfil : perfilDesdeRolViejo(data.role),
      modules: user.modules,
      metodo: 'clave',
      ...(typeof userDoc?.versionDeSesion === 'number' ? { versionDeSesion: userDoc.versionDeSesion } : {}),
    });

    return {
      success: true,
      user,
    };
  } catch (err) {
    console.error('[auth] loginUser error:', err);
    // Se distingue "la base no contesta" de cualquier otro fallo. Antes los dos
    // terminaban en el mismo texto vago y el dueno creia que era su clave.
    // El diagnostico va tambien aca: es el camino que recorre el fallo mas comun
    // -la base que no contesta- y era justo el que quedaba sin explicacion.
    const diagnostico = await diagnosticarAcceso().catch(() => undefined);
    if (laBaseNoContesto(err)) {
      return { success: false, error: AVISO_BASE_CAIDA, diagnostico };
    }
    return { success: false, error: 'Error al iniciar sesión. Intentá de nuevo.', diagnostico };
  }
}

// ── Password recovery ──────────────────────────────────────────────────────

export interface SecurityQuestionsResult {
  success: boolean;
  questions?: { q1: string; q2: string; q3: string };
  /** True when the user has no security questions set — show a hint about the default password. */
  noQuestionsConfigured?: boolean;
  error?: string;
}

/**
 * Returns the 3 security question texts for a given email (answers not included).
 */
export async function getSecurityQuestions(
  email: string
): Promise<SecurityQuestionsResult> {
  try {
    await enforcePublicRateLimit({
      scope: 'preguntas-seguridad-get',
      identity: email.trim().toLowerCase(),
      limit: 10,
      windowMs: 60_000,
    });
  } catch {
    return { success: false, error: 'Demasiados intentos seguidos. Esperá un minuto y volvé a probar.' };
  }
  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  try {
    const snapshot = await dbAdmin
      .collection('users')
      .where('email', '==', email.trim().toLowerCase())
      .limit(1)
      .get();

    if (snapshot.empty) {
      return { success: false, error: 'No se encontró ningún usuario con ese correo.' };
    }

    const data = snapshot.docs[0].data();
    const sq = data.securityQuestions ?? {};

    if (!sq.q1?.question || !sq.q2?.question || !sq.q3?.question) {
      return {
        success: false,
        noQuestionsConfigured: true,
        error:
          'Este usuario no tiene preguntas de seguridad configuradas. ' +
          'Solicitá al administrador que restablezca el acceso y luego configurá tus preguntas de seguridad.',
      };
    }

    return {
      success: true,
      questions: {
        q1: sq.q1.question,
        q2: sq.q2.question,
        q3: sq.q3.question,
      },
    };
  } catch (err) {
    console.error('[auth] getSecurityQuestions error:', err);
    return { success: false, error: 'Error al obtener las preguntas.' };
  }
}

/**
 * Verifies the 3 security answers and, if correct, resets the user's password.
 */
export async function resetPasswordWithQuestions(
  email: string,
  answers: { a1: string; a2: string; a3: string },
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await enforcePublicRateLimit({
      scope: 'preguntas-seguridad-reset',
      identity: email.trim().toLowerCase(),
      limit: 5,
      windowMs: 15 * 60_000,
    });
  } catch {
    return { success: false, error: 'Demasiados intentos seguidos con respuestas incorrectas. Esperá 15 minutos.' };
  }
  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  try {
    const snapshot = await dbAdmin
      .collection('users')
      .where('email', '==', email.trim().toLowerCase())
      .limit(1)
      .get();

    if (snapshot.empty) {
      return { success: false, error: 'Usuario no encontrado.' };
    }

    const doc = snapshot.docs[0];
    const data = doc.data();

    // El auditor inactivo o cerrado no puede ingresar (Orden 276)
    if (data.perfil === 'auditor' || data.role === 'auditor') {
      if (data.activo === false || Boolean(data.cerradoEl)) {
        return {
          success: false,
          error: 'El acceso de auditor está cerrado. El dueño debe volver a abrirlo.',
        };
      }
    }
    const sq = data.securityQuestions ?? {};

    if (!sq.q1?.answer || !sq.q2?.answer || !sq.q3?.answer) {
      return {
        success: false,
        error:
          'Este usuario no tiene preguntas de seguridad configuradas. ' +
          'Solicitá al administrador que restablezca el acceso.',
      };
    }

    const a1 = normalizeAnswer(answers.a1);
    const a2 = normalizeAnswer(answers.a2);
    const a3 = normalizeAnswer(answers.a3);

    if (
      !verifyValue(a1, sq.q1.answer) ||
      !verifyValue(a2, sq.q2.answer) ||
      !verifyValue(a3, sq.q3.answer)
    ) {
      return { success: false, error: 'Una o más respuestas son incorrectas.' };
    }

    if (newPassword.length < 8) {
      return { success: false, error: 'La contraseña debe tener al menos 8 caracteres.' };
    }

    await doc.ref.update({
      passwordHash: hashValue(newPassword),
      mustChangePassword: false,
      updatedAt: new Date().toISOString(),
    });

    return { success: true };
  } catch (err) {
    console.error('[auth] resetPasswordWithQuestions error:', err);
    return { success: false, error: 'Error al restablecer la contraseña.' };
  }
}

// ── Change password ────────────────────────────────────────────────────────

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const session = await verifySession();
  if (!session.success || !session.user) {
    return { success: false, error: 'Sesion no autorizada.' };
  }
  const esPropio = session.user.userId === userId;
  const esAdmin = puede(session.user, PERMISOS.ADMINISTRACION);
  if (!esPropio && !esAdmin) {
    return { success: false, error: 'No autorizado para cambiar la contraseña de otro usuario.' };
  }
  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  try {
    const docRef = dbAdmin.collection('users').doc(userId);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      return { success: false, error: 'Usuario no encontrado.' };
    }

    const data = docSnap.data()!;

    if (!verifyValue(currentPassword, data.passwordHash)) {
      return { success: false, error: 'La contraseña actual es incorrecta.' };
    }

    if (newPassword.length < 8) {
      return { success: false, error: 'La nueva contraseña debe tener al menos 8 caracteres.' };
    }

    await docRef.update({
      passwordHash: hashValue(newPassword),
      mustChangePassword: false,
      updatedAt: new Date().toISOString(),
    });

    return { success: true };
  } catch (err) {
    console.error('[auth] changePassword error:', err);
    return { success: false, error: 'Error al cambiar la contraseña.' };
  }
}

// ── Security questions management ─────────────────────────────────────────

const SECURITY_QUESTIONS = [
  '¿Nombre de tu primera mascota?',
  '¿Tu color favorito?',
  '¿Nombre de tu escuela?',
] as const;

export async function updateSecurityQuestions(
  userId: string,
  questions: {
    q1: { question: string; answer: string };
    q2: { question: string; answer: string };
    q3: { question: string; answer: string };
  }
): Promise<{ success: boolean; error?: string }> {
  // Las preguntas de seguridad son lo que permite recuperar una cuenta. Esta
  // funcion aceptaba cualquier usuario sin comprobar nada: alguien de afuera
  // podia ponerle sus propias respuestas a la cuenta de otro y despues entrar
  // por el camino de "olvide mi clave". Cada uno cambia las suyas; el
  // administrador puede cambiar las de cualquiera.
  const auth = await verifySession();
  if (!auth.success) return { success: false, error: auth.error ?? 'Sesion no autorizada.' };
  // El auditor tiene todos los permisos para PROBAR, pero cambiarle las preguntas a otra cuenta es la puerta para
  // quedarse con ella por "olvidé mi clave": eso lo hace sólo un administrador de verdad (auditoría externa 21/11/2026).
  const esAuditor = auth.user?.perfil === 'auditor' || auth.user?.role === 'auditor';
  if ((!esAdministrador(auth.user) || esAuditor) && auth.user?.userId !== userId) {
    return { success: false, error: 'Solo podes cambiar tus propias preguntas de seguridad.' };
  }

  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  try {
    const docRef = dbAdmin.collection('users').doc(userId);

    await docRef.update({
      securityQuestions: {
        q1: { question: questions.q1.question, answer: hashValue(normalizeAnswer(questions.q1.answer)) },
        q2: { question: questions.q2.question, answer: hashValue(normalizeAnswer(questions.q2.answer)) },
        q3: { question: questions.q3.question, answer: hashValue(normalizeAnswer(questions.q3.answer)) },
      },
      updatedAt: new Date().toISOString(),
    });

    return { success: true };
  } catch (err) {
    console.error('[auth] updateSecurityQuestions error:', err);
    return { success: false, error: 'Error al guardar las preguntas de seguridad.' };
  }
}

export async function getUserSecurityQuestionsForEdit(
  userId: string
): Promise<{
  success: boolean;
  data?: { q1: string; q2: string; q3: string };
  error?: string;
}> {
  const yo = await requireAppSession();
  // Las preguntas de recuperación de otra cuenta las ve sólo un administrador (no el auditor): son media llave.
  const yoAuditor = yo.perfil === 'auditor' || yo.role === 'auditor';
  if (yo.userId !== userId && (!esAdministrador(yo) || yoAuditor)) {
    return { success: false, error: 'Solo podes ver tus propias preguntas de seguridad.' };
  }
  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  try {
    const docSnap = await dbAdmin.collection('users').doc(userId).get();
    if (!docSnap.exists) return { success: false, error: 'Usuario no encontrado.' };

    const sq = docSnap.data()?.securityQuestions ?? {};
    return {
      success: true,
      data: {
        q1: sq.q1?.question ?? '',
        q2: sq.q2?.question ?? '',
        q3: sq.q3?.question ?? '',
      },
    };
  } catch (err) {
    console.error('[auth] getUserSecurityQuestionsForEdit error:', err);
    return { success: false, error: 'Error al obtener preguntas.' };
  }
}

// ── User management (admin) ────────────────────────────────────────────────

export async function listUsers(): Promise<{
  success: boolean;
  users?: PublicUserRecord[];
  error?: string;
}> {
  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  const auth = await verifySession();
  if (!auth.success) return { success: false, error: auth.error || 'No autorizado' };
  if (!puede(auth.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Acceso restringido a administradores.' };
  // El auditor mira la lista (sin claves ni respuestas de seguridad); crear y cambiar usuarios sigue cerrado más abajo.
  // Antes devolvía "Un auditor no puede crear usuarios" con sólo abrir la pantalla (auditor externo, 12/11/2026).

  try {
    const snapshot = await dbAdmin
      .collection('users')
      .orderBy('createdAt', 'asc')
      .get();

    const users: PublicUserRecord[] = snapshot.docs.map((doc: any) => {
      const d = doc.data();
      const sq = d.securityQuestions ?? {};
      return {
        id: doc.id,
        email: d.email,
        role: d.role,
        perfil: (d.perfil !== undefined && d.perfil !== null && String(d.perfil) !== '') ? d.perfil : perfilDesdeRolViejo(d.role),
        modules: d.modules,
        mustChangePassword: d.mustChangePassword ?? false,
        hasSecurityQuestions: !!(sq.q1?.answer && sq.q2?.answer && sq.q3?.answer),
        createdAt: d.createdAt,
      };
    });

    return { success: true, users };
  } catch (err) {
    console.error('[auth] listUsers error:', err);
    return { success: false, error: 'Error al obtener usuarios.' };
  }
}

export async function createUser(data: {
  email: string;
  password: string;
  role: 'admin' | 'user';
  /** Perfil que decide a que entra. Si no viene, se deduce del rol. */
  perfil?: Perfil;
  modules: string[];
}): Promise<{ success: boolean; id?: string; error?: string }> {
  const db = dbAdmin;
  if (!db) return { success: false, error: 'Base de datos no disponible.' };

  const auth = await verifySession();
  // Usuarios, perfiles, claves y accesos los maneja sólo el dueño: el auditor prueba todo menos esto (17/11/2026).
  if (await (await import('@/lib/auth/solo-lectura')).esSesionDeAuditor()) return { success: false, error: 'Acceso de auditor: usuarios, permisos y claves los maneja sólo el dueño.' } as any;
  if (!auth.success) return { success: false, error: auth.error || 'No autorizado' };
  if (!puede(auth.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Acceso restringido a administradores.' };
  if (auth.user?.perfil === 'auditor') return { success: false, error: 'Un auditor no puede crear usuarios.' };

  const email = data.email.trim().toLowerCase();
  if (data.password.length < 8) {
    return { success: false, error: 'La contraseña debe tener al menos 8 caracteres.' };
  }

  return await conCandadoDeUsuarios(async () => {
    try {
      // Check uniqueness
      const existing = await db
        .collection('users')
        .where('email', '==', email)
        .limit(1)
        .get();

      if (!existing.empty) {
        return { success: false, error: 'Ya existe un usuario con ese correo.' };
      }

      const docRef = await db.collection('users').add({
        email,
        passwordHash: hashValue(data.password),
        role: data.role,
        perfil: esPerfilValido(data.perfil) ? data.perfil : perfilDesdeRolViejo(data.role),
        modules: data.modules,
        securityQuestions: {},
        mustChangePassword: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      return { success: true, id: docRef.id };
    } catch (err) {
      console.error('[auth] createUser error:', err);
      return { success: false, error: 'Error al crear el usuario.' };
    }
  });
}

// Orden 252, punto 4: el turno en memoria cuida un solo servidor. Con dos servidores, dos bajas a la
// vez contaban "quedan 2 dueños" cada una y dejaban cero. El candado con nombre vive en la base y
// serializa la cuenta y el cambio entre servidores; si no se puede tomar, no se cambia nada.
async function conCandadoDeUsuarios<T extends { success: boolean; error?: string }>(
  fn: () => Promise<T>,
): Promise<T | { success: false; error: string }> {
  return usersMutex.runExclusive(async () => {
    const { tomarCandado, soltarCandado } = await import('@/lib/automatico/candado-con-nombre');
    const dueno = await tomarCandado('usuarios-y-duenios', 60_000);
    if (!dueno) {
      return { success: false, error: 'Otra persona está cambiando usuarios en este momento. Probá de nuevo en unos segundos.' };
    }
    try {
      return await fn();
    } finally {
      await soltarCandado('usuarios-y-duenios', dueno);
    }
  });
}

export async function updateUserModules(
  userId: string,
  modules: string[],
  role: 'admin' | 'user',
  perfil?: Perfil,
): Promise<{ success: boolean; error?: string }> {
  const db = dbAdmin;
  if (!db) return { success: false, error: 'Base de datos no disponible.' };

  const session = await requireSession();
  // Usuarios, perfiles, claves y accesos los maneja sólo el dueño: el auditor prueba todo menos esto (17/11/2026).
  if (await (await import('@/lib/auth/solo-lectura')).esSesionDeAuditor()) return { success: false, error: 'Acceso de auditor: usuarios, permisos y claves los maneja sólo el dueño.' } as any;
  if (!session.ok) return { success: false, error: session.error || 'No autorizado' };
  if (!puede(session.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Acceso restringido a administradores.' };
  if (session.user?.perfil === 'auditor') return { success: false, error: 'Un auditor no puede modificar usuarios ni permisos.' };

  if (perfil !== undefined && perfil !== null && String(perfil) !== '') {
    if (!esPerfilValido(perfil)) {
      return { success: false, error: 'Tu usuario tiene un perfil que no existe. Pedile al dueño que lo corrija.' };
    }
  }

  return await conCandadoDeUsuarios(async () => {
    try {
      const userDocRef = db.collection('users').doc(userId);
      const userSnap = await userDocRef.get();
      if (!userSnap.exists) {
        return { success: false, error: 'Usuario no encontrado.' };
      }

      const targetData = userSnap.data() || {};
      const targetPerfilActual = (targetData.perfil !== undefined && targetData.perfil !== null && String(targetData.perfil) !== '')
        ? targetData.perfil
        : perfilDesdeRolViejo(targetData.role);

      const nuevoPerfil = (perfil !== undefined && perfil !== null && String(perfil) !== '')
        ? perfil
        : perfilDesdeRolViejo(role);

      if (targetPerfilActual === 'dueno' && nuevoPerfil !== 'dueno') {
        const allUsersSnap = await db.collection('users').get();
        const duenosCount = allUsersSnap.docs.filter((d: any) => {
          const u = d.data();
          const p = (u.perfil !== undefined && u.perfil !== null && String(u.perfil) !== '')
            ? u.perfil
            : perfilDesdeRolViejo(u.role);
          return p === 'dueno';
        }).length;

        if (duenosCount <= 1) {
          return { success: false, error: 'Tiene que quedar al menos un dueño.' };
        }

        if (session.user.userId === userId && duenosCount <= 1) {
          return { success: false, error: 'Tiene que quedar al menos un dueño.' };
        }
      }

      const currentVersion = typeof targetData.versionDeSesion === 'number' ? targetData.versionDeSesion : 1;
      await userDocRef.update({
        modules,
        role,
        perfil: nuevoPerfil,
        versionDeSesion: currentVersion + 1,
        updatedAt: new Date().toISOString(),
      });

      invalidateUserSessionCache(userId);
      return { success: true };
    } catch (err) {
      console.error('[auth] updateUserModules error:', err);
      return { success: false, error: 'Error al actualizar permisos.' };
    }
  });
}

export async function deleteUser(
  userId: string
): Promise<{ success: boolean; error?: string }> {
  const db = dbAdmin;
  if (!db) return { success: false, error: 'Base de datos no disponible.' };

  const session = await requireSession();
  // Usuarios, perfiles, claves y accesos los maneja sólo el dueño: el auditor prueba todo menos esto (17/11/2026).
  if (await (await import('@/lib/auth/solo-lectura')).esSesionDeAuditor()) return { success: false, error: 'Acceso de auditor: usuarios, permisos y claves los maneja sólo el dueño.' } as any;
  if (!session.ok) return { success: false, error: session.error || 'No autorizado' };
  if (!puede(session.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Acceso restringido a administradores.' };
  if (session.user?.perfil === 'auditor') return { success: false, error: 'Un auditor no puede modificar usuarios ni permisos.' };

  return await conCandadoDeUsuarios(async () => {
    try {
      const userDocRef = db.collection('users').doc(userId);
      const userSnap = await userDocRef.get();
      if (!userSnap.exists) {
        return { success: false, error: 'Usuario no encontrado.' };
      }

      const targetData = userSnap.data() || {};
      const targetPerfil = (targetData.perfil !== undefined && targetData.perfil !== null && String(targetData.perfil) !== '')
        ? targetData.perfil
        : perfilDesdeRolViejo(targetData.role);

      const allUsersSnap = await db.collection('users').get();
      const duenosCount = allUsersSnap.docs.filter((d: any) => {
        const u = d.data();
        const p = (u.perfil !== undefined && u.perfil !== null && String(u.perfil) !== '')
          ? u.perfil
          : perfilDesdeRolViejo(u.role);
        return p === 'dueno';
      }).length;

      if (session.user.userId === userId && duenosCount <= 1) {
        return { success: false, error: 'Tiene que quedar al menos un dueño.' };
      }

      if (targetPerfil === 'dueno') {
        if (duenosCount <= 1) {
          return { success: false, error: 'Tiene que quedar al menos un dueño.' };
        }
      }

      await userDocRef.delete();
      invalidateUserSessionCache(userId);
      return { success: true };
    } catch (err) {
      console.error('[auth] deleteUser error:', err);
      return { success: false, error: 'Error al eliminar el usuario.' };
    }
  });
}

export async function adminResetUserPassword(
  userId: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  const session = await requireSession();
  // Usuarios, perfiles, claves y accesos los maneja sólo el dueño: el auditor prueba todo menos esto (17/11/2026).
  if (await (await import('@/lib/auth/solo-lectura')).esSesionDeAuditor()) return { success: false, error: 'Acceso de auditor: usuarios, permisos y claves los maneja sólo el dueño.' } as any;
  if (!session.ok) return { success: false, error: session.error || 'No autorizado' };
  if (!puede(session.user, PERMISOS.ADMINISTRACION)) return { success: false, error: 'Acceso restringido a administradores.' };
  if (session.user?.perfil === 'auditor') return { success: false, error: 'Un auditor no puede modificar usuarios ni permisos.' };

  try {
    if (newPassword.length < 8) {
      return { success: false, error: 'La contraseña debe tener al menos 8 caracteres.' };
    }

    const userDocRef = dbAdmin.collection('users').doc(userId);
    const docSnap = await userDocRef.get();
    const data = docSnap.exists ? docSnap.data() || {} : {};
    const currentVersion = typeof data.versionDeSesion === 'number' ? data.versionDeSesion : 1;

    await userDocRef.update({
      passwordHash: hashValue(newPassword),
      mustChangePassword: true,
      versionDeSesion: currentVersion + 1,
      updatedAt: new Date().toISOString(),
    });

    invalidateUserSessionCache(userId);
    return { success: true };
  } catch (err) {
    console.error('[auth] adminResetUserPassword error:', err);
    return { success: false, error: 'Error al restablecer la contraseña.' };
  }
}

// ── Acceso de auditor externo (Orden 276) ───────────────────────────────────

export interface HistorialAuditorItem {
  id?: string;
  email: string;
  abiertoEl: string;
  cerradoEl: string | null;
  activo: boolean;
}

/**
 * Una cuenta del equipo que el acceso de auditor convirtió por error (antes del arreglo del 12/11/2026):
 * ya existía antes de que se abriera el acceso. Las de auditor de verdad se crean en el mismo momento.
 */
function esCuentaDelEquipoConvertidaEnAuditor(data: Record<string, any> | undefined): boolean {
  if (!data || (data.perfil !== 'auditor' && data.role !== 'auditor')) return false;
  const creada = Date.parse(data.createdAt || '');
  const abierto = Date.parse(data.abiertoEl || '');
  if (!Number.isFinite(creada) || !Number.isFinite(abierto)) return false;
  // Después del arreglo ya no se puede convertir una cuenta: lo de más tarde no se toca.
  if (abierto > Date.parse('2026-11-14T00:00:00Z')) return false;
  return creada < abierto - 10 * 60_000;
}

export async function abrirAccesoAuditor(input: { email: string } | string): Promise<{
  success: boolean;
  email?: string;
  password?: string;
  error?: string;
  abiertoEl?: string;
}> {
  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  const session = await verifySession();
  // Usuarios, perfiles, claves y accesos los maneja sólo el dueño: el auditor prueba todo menos esto (17/11/2026).
  if (await (await import('@/lib/auth/solo-lectura')).esSesionDeAuditor()) return { success: false, error: 'Acceso de auditor: usuarios, permisos y claves los maneja sólo el dueño.' } as any;
  if (!session.success || !session.user) {
    return { success: false, error: 'Sesión no autorizada.' };
  }
  if (session.user.perfil === 'auditor') {
    return { success: false, error: 'Un auditor no puede abrir accesos de auditor.' };
  }
  if (perfilDe(session.user) !== 'dueno') {
    return { success: false, error: 'Solo el dueño puede abrir el acceso de auditor.' };
  }

  const rawEmail = typeof input === 'string' ? input : input?.email;
  const email = (rawEmail || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return { success: false, error: 'Ingresá un correo electrónico válido.' };
  }

  const password = `Auditor-${crypto.randomBytes(3).toString('hex').toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const passwordHash = hashValue(password);
  const ahora = new Date().toISOString();

  try {
    const snapshot = await dbAdmin
      .collection('users')
      .where('email', '==', email)
      .limit(1)
      .get();

    let userId: string;
    if (!snapshot.empty) {
      const doc = snapshot.docs[0];
      const existente = doc.data() || {};
      // 12/11/2026: con el correo de alguien del equipo, esa cuenta quedaba convertida en auditor
      // (perdía sus permisos y su clave). Sólo se reabre una cuenta que ya era de auditor.
      if (existente.perfil !== 'auditor' && existente.role !== 'auditor') {
        return {
          success: false,
          error: 'Ese correo ya es de una cuenta del equipo. Para el auditor usá un correo distinto, que no tenga cuenta en la app.',
        };
      }
      userId = doc.id;
      const currentVersion = typeof doc.data()?.versionDeSesion === 'number' ? doc.data().versionDeSesion : 1;
      await doc.ref.update({
        passwordHash,
        perfil: 'auditor',
        role: 'user',
        activo: true,
        abiertoEl: ahora,
        cerradoEl: null,
        versionDeSesion: currentVersion + 1,
        mustChangePassword: false,
        updatedAt: ahora,
      });
    } else {
      const docRef = await dbAdmin.collection('users').add({
        email,
        passwordHash,
        perfil: 'auditor',
        role: 'user',
        modules: ['all'],
        activo: true,
        abiertoEl: ahora,
        cerradoEl: null,
        versionDeSesion: 1,
        mustChangePassword: false,
        createdAt: ahora,
        updatedAt: ahora,
      });
      userId = docRef.id;
    }

    limpiarAuditorCortado(email);
    limpiarAuditorCortado(userId);
    invalidateUserSessionCache(userId);

    try {
      const { mutateGenericJsonArray } = await import('@/lib/generic-json-store');
      await mutateGenericJsonArray<HistorialAuditorItem>('auditores-historial.json', (historial) => [
        ...(Array.isArray(historial) ? historial : []),
        {
          id: crypto.randomUUID(),
          email,
          abiertoEl: ahora,
          cerradoEl: null,
          activo: true,
        },
      ]);
    } catch (histError) {
      console.warn('[auth] No se pudo guardar en auditores-historial.json:', histError);
    }

    return {
      success: true,
      email,
      password,
      abiertoEl: ahora,
    };
  } catch (err: any) {
    console.error('[auth] abrirAccesoAuditor error:', err);
    return { success: false, error: err?.message || 'Error al abrir el acceso de auditor.' };
  }
}

export async function cerrarAccesoAuditor(emailAuditor?: string): Promise<{
  success: boolean;
  cerradoEl?: string;
  error?: string;
}> {
  if (!dbAdmin) return { success: false, error: 'Base de datos no disponible.' };

  const session = await verifySession();
  // Usuarios, perfiles, claves y accesos los maneja sólo el dueño: el auditor prueba todo menos esto (17/11/2026).
  if (await (await import('@/lib/auth/solo-lectura')).esSesionDeAuditor()) return { success: false, error: 'Acceso de auditor: usuarios, permisos y claves los maneja sólo el dueño.' } as any;
  if (!session.success || !session.user) {
    return { success: false, error: 'Sesión no autorizada.' };
  }
  if (session.user.perfil === 'auditor') {
    return { success: false, error: 'Un auditor no puede cerrar accesos de auditor.' };
  }
  if (perfilDe(session.user) !== 'dueno') {
    return { success: false, error: 'Solo el dueño puede cerrar el acceso de auditor.' };
  }

  const ahora = new Date().toISOString();

  try {
    let query: any = dbAdmin.collection('users').where('perfil', '==', 'auditor');
    if (emailAuditor) {
      query = dbAdmin.collection('users').where('email', '==', emailAuditor.trim().toLowerCase());
    }
    const snapshot = await query.get();

    for (const doc of snapshot.docs) {
      const d = doc.data();
      const currentVersion = typeof d.versionDeSesion === 'number' ? d.versionDeSesion : 1;
      await doc.ref.update({
        activo: false,
        cerradoEl: ahora,
        versionDeSesion: currentVersion + 1,
        updatedAt: ahora,
      });
      if (d.email) registrarAuditorCortado(d.email);
      registrarAuditorCortado(doc.id);
      invalidateUserSessionCache(doc.id);
    }

    if (emailAuditor) {
      registrarAuditorCortado(emailAuditor);
    }

    try {
      const { mutateGenericJsonArray } = await import('@/lib/generic-json-store');
      await mutateGenericJsonArray<HistorialAuditorItem>('auditores-historial.json', (lista) => {
        const historial = Array.isArray(lista) ? lista : [];
        return historial.map((item) => {
          if (!emailAuditor || item.email.toLowerCase() === emailAuditor.toLowerCase()) {
            if (item.activo || !item.cerradoEl) {
              return { ...item, activo: false, cerradoEl: ahora };
            }
          }
          return item;
        });
      });
    } catch (histError) {
      console.warn('[auth] No se pudo actualizar auditores-historial.json:', histError);
    }

    return {
      success: true,
      cerradoEl: ahora,
    };
  } catch (err: any) {
    console.error('[auth] cerrarAccesoAuditor error:', err);
    return { success: false, error: err?.message || 'Error al cerrar el acceso de auditor.' };
  }
}

export async function obtenerEstadoAuditor(): Promise<{
  success: boolean;
  activo: boolean;
  email?: string;
  abiertoEl?: string;
  cerradoEl?: string | null;
  historial: HistorialAuditorItem[];
  error?: string;
  /** El que pregunta es el dueño: la tarjeta se muestra aunque el estado no se haya podido leer. */
  esDueno?: boolean;
}> {
  const session = await verifySession();
  if (!session.success || !session.user) {
    return { success: false, activo: false, historial: [], error: 'Sesión no autorizada.' };
  }
  // Mismo control que abrir y cerrar el acceso: sólo el dueño, también con cuenta vieja (rol admin sin perfil).
  if (perfilDe(session.user) !== 'dueno') {
    return { success: false, activo: false, historial: [], error: 'Acceso restringido.' };
  }
  if (!dbAdmin) {
    return { success: false, esDueno: true, activo: false, historial: [], error: 'Base de datos no disponible.' };
  }

  try {
    const snapshot = await dbAdmin
      .collection('users')
      .where('perfil', '==', 'auditor')
      .limit(1)
      .get();

    let activo = false;
    let email: string | undefined;
    let abiertoEl: string | undefined;
    let cerradoEl: string | null = null;

    if (!snapshot.empty) {
      const d = snapshot.docs[0].data();
      email = d.email;
      activo = d.activo === true && !d.cerradoEl;
      abiertoEl = d.abiertoEl;
      cerradoEl = d.cerradoEl || null;
    }

    // El historial es un extra: si no se puede leer, la tarjeta igual deja abrir y cerrar el acceso.
    let historial: HistorialAuditorItem[] = [];
    try {
      historial = await readData<HistorialAuditorItem[]>('auditores-historial.json', []);
    } catch {
      historial = [];
    }

    return {
      success: true,
      esDueno: true,
      activo,
      email,
      abiertoEl,
      cerradoEl,
      historial,
    };
  } catch (err: any) {
    return { success: false, esDueno: true, activo: false, historial: [], error: err?.message || 'No se pudo leer el estado.' };
  }
}

export async function chequearAvisoAuditor14Dias(ahora: Date = new Date()): Promise<{
  debeAvisar: boolean;
  mensaje?: string;
  email?: string;
  abiertoEl?: string;
  activo?: boolean;
}> {
  const session = await verifySession();
  if (!session.success || !session.user || perfilDe(session.user) !== 'dueno') {
    return { debeAvisar: false };
  }
  if (!dbAdmin) return { debeAvisar: false };

  try {
    const snapshot = await dbAdmin
      .collection('users')
      .where('perfil', '==', 'auditor')
      .get();

    for (const doc of snapshot.docs) {
      const data = doc.data();
      if (data.activo === true && !data.cerradoEl && data.abiertoEl) {
        const abiertoMs = new Date(data.abiertoEl).getTime();
        const dias = Math.floor((ahora.getTime() - abiertoMs) / (1000 * 60 * 60 * 24));
        if (dias >= 14) {
          const fechaFormateada = new Date(data.abiertoEl).toLocaleDateString('es-UY', {
            day: 'numeric',
            month: 'numeric',
            year: 'numeric',
          });
          const mensaje = `El acceso de auditor sigue abierto desde el ${fechaFormateada}: ¿lo cierro?`;
          return {
            debeAvisar: true,
            mensaje,
            email: data.email,
            abiertoEl: data.abiertoEl,
            activo: true, // El acceso sigue abierto, no se cierra solo.
          };
        }
      }
    }
  } catch (err) {
    console.warn('[auth] chequearAvisoAuditor14Dias error:', err);
  }
  return { debeAvisar: false };
}

import crypto from 'crypto';
import { exigirQueNoSalgaAfuera } from '@/lib/auth/solo-lectura';
import { clavesIguales } from '@/lib/security/claves-iguales';
import type { Empleado } from '@/types/empleado';
import type { FiestaEnPlanificacion, PersonalAsignadoDetalleStorage } from '@/types/fiesta';
import type { Rol } from '@/types/rol';
import type { GoogleTokenResponse, GoogleWorkspaceAccount, GoogleWorkspaceAccountKind } from '@/types/google-workspace';
export type { GoogleTokenResponse, GoogleWorkspaceAccount, GoogleWorkspaceAccountKind };
export { buildGoogleCalendarTemplateUrl, googleCalendarDate } from './google-workspace-urls';
export type { GoogleWorkspaceEventInput } from './google-workspace-urls';
import type { GoogleWorkspaceEventInput } from './google-workspace-urls';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
const GOOGLE_GMAIL_API = 'https://gmail.googleapis.com/gmail/v1';
const GOOGLE_PEOPLE_API = 'https://people.googleapis.com/v1';
const GOOGLE_PEOPLE_TIMEOUT_MS = 8_000;
const MONTEVIDEO_TZ = 'America/Montevideo';

export const GOOGLE_WORKSPACE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/contacts',
];

export const GOOGLE_CONTACTS_SCOPE = 'https://www.googleapis.com/auth/contacts';

export interface GoogleContactInput {
  name: string;
  email?: string;
  phone?: string;
  organization?: string;
  notes?: string;
}

export interface GoogleContactSyncResult {
  created: boolean;
  resourceName: string;
}

export interface GoogleOAuthState {
  kind: GoogleWorkspaceAccountKind;
  employeeId?: string;
  returnTo?: string;
  uid?: string;
  iat?: number;
}

const GOOGLE_OAUTH_STATE_MAX_AGE_MS = 30 * 60 * 1000;

function base64UrlEncode(value: string) {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(value: string) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = `${normalized}${'='.repeat((4 - (normalized.length % 4)) % 4)}`;
  return Buffer.from(padded, 'base64').toString('utf8');
}

let localGoogleStateSecret = '';

function getGoogleStateSecret(): string {
  const secret = process.env.AK_SESSION_SECRET || process.env.SESSION_SECRET;
  if (secret) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Diagnóstico de configuración: Falta configurar una clave privada de sesión (AK_SESSION_SECRET) en el servidor de producción.');
  }
  localGoogleStateSecret ||= crypto.randomBytes(32).toString('hex');
  return localGoogleStateSecret;
}

export function encodeGoogleState(state: GoogleOAuthState) {
  const payloadObj: GoogleOAuthState = {
    ...state,
    iat: typeof state.iat === 'number' ? state.iat : Date.now(),
  };
  const payload = base64UrlEncode(JSON.stringify(payloadObj));
  const sig = crypto.createHmac('sha256', getGoogleStateSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function decodeGoogleState(rawState: string | null): GoogleOAuthState | null {
  if (!rawState || typeof rawState !== 'string') return null;
  try {
    const parts = rawState.split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getGoogleStateSecret()).update(payload).digest('hex');
    if (!clavesIguales(sig, expectedSig)) {
      console.warn('[google-workspace] HMAC signature mismatch en state');
      return null;
    }
    const parsed = JSON.parse(base64UrlDecode(payload));
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.kind !== 'company' && parsed.kind !== 'employee') return null;
    if (typeof parsed.iat === 'number') {
      const ageMs = Date.now() - parsed.iat;
      if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > GOOGLE_OAUTH_STATE_MAX_AGE_MS) {
        return null;
      }
    }
    return {
      kind: parsed.kind,
      employeeId: typeof parsed.employeeId === 'string' ? parsed.employeeId : undefined,
      returnTo: typeof parsed.returnTo === 'string' ? parsed.returnTo : undefined,
      uid: typeof parsed.uid === 'string' ? parsed.uid : undefined,
      iat: typeof parsed.iat === 'number' ? parsed.iat : undefined,
    };
  } catch {
    return null;
  }
}

export function getPublicAppOrigin(origin?: string, headersList?: Headers | { [key: string]: string | undefined }) {
  let candidate = '';
  const envUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (envUrl && isUsableGoogleRedirectOrigin(envUrl.replace(/\/$/g, ''))) {
    candidate = envUrl.replace(/\/$/g, '');
  } else if (origin && isUsableGoogleRedirectOrigin(origin.replace(/\/$/g, ''))) {
    candidate = origin.replace(/\/$/g, '');
  } else if (headersList) {
    const getHeader = (name: string) => {
      if (typeof (headersList as Headers).get === 'function') {
        return (headersList as Headers).get(name);
      }
      return (headersList as { [key: string]: string | undefined })[name] || (headersList as { [key: string]: string | undefined })[name.toLowerCase()];
    };
    const xForwardedHost = getHeader('x-forwarded-host');
    const xForwardedProto = getHeader('x-forwarded-proto') || 'https';
    const host = getHeader('host');
    const h = xForwardedHost || host;
    if (h && !h.includes('0.0.0.0') && !h.includes('[::]') && isUsableGoogleRedirectOrigin(`${xForwardedProto}://${h}`.replace(/\/$/g, ''))) {
      candidate = `${xForwardedProto}://${h}`.replace(/\/$/g, '');
    }
  }

  return candidate ? candidate.replace(/\/$/g, '') : '';
}

function isUsableGoogleRedirectOrigin(origin: string) {
  try {
    const url = new URL(origin);
    const isHttp = url.protocol === 'http:' || url.protocol === 'https:';
    const isOriginOnly = url.origin === origin;
    const isReachableHost = url.hostname !== '0.0.0.0' && url.hostname !== '[::]';
    return isHttp && isOriginOnly && isReachableHost;
  } catch {
    return false;
  }
}

export function getSafeGoogleReturnPath(returnTo: string | undefined, fallbackPath: string) {
  if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) {
    return fallbackPath;
  }
  return returnTo;
}

export function getGoogleRedirectUri(origin?: string) {
  const configuredOrigin = getPublicAppOrigin(origin);
  const path = process.env.GOOGLE_OAUTH_REDIRECT_PATH || '/api/google/oauth/callback';
  return `${configuredOrigin}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function getServiceAccountAccessToken(
  scopes: string[] = [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/calendar.events',
  ]
): Promise<string | null> {
  if (typeof window !== 'undefined') return null;

  const email =
    process.env.GOOGLE_WORKSPACE_CLIENT_EMAIL ||
    'ak-calendar@presupuestador-ak-producciones.iam.gserviceaccount.com';
  const privateKey = process.env.GOOGLE_WORKSPACE_PRIVATE_KEY;

  if (!privateKey || !email) return null;

  try {
    const crypto = await import('crypto');
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', typ: 'JWT' };
    const claimSet = {
      iss: email,
      scope: scopes.join(' '),
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    };

    const encHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
    const encClaims = Buffer.from(JSON.stringify(claimSet)).toString('base64url');
    const sigInput = `${encHeader}.${encClaims}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(sigInput);
    const sig = signer.sign(privateKey.replace(/\\n/g, '\n'), 'base64url');
    const jwt = `${sigInput}.${sig}`;

    const response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
      }),
    });

    if (!response.ok) {
      console.error('[GoogleWorkspace] Service account token failed:', await response.text());
      return null;
    }

    const data = (await response.json()) as { access_token: string };
    return data.access_token;
  } catch (err) {
    console.error('[GoogleWorkspace] Error generating service account token:', err);
    return null;
  }
}

export function hasServiceAccountKey(): boolean {
  if (typeof window !== 'undefined') return false;
  return Boolean(process.env.GOOGLE_WORKSPACE_PRIVATE_KEY);
}

export function getMissingGoogleConfig(origin?: string) {
  const missing: string[] = [];
  if (!process.env.GOOGLE_CLIENT_ID) missing.push('GOOGLE_CLIENT_ID');
  if (!process.env.GOOGLE_CLIENT_SECRET) missing.push('GOOGLE_CLIENT_SECRET');
  if (!isUsableGoogleRedirectOrigin(getPublicAppOrigin(origin))) {
    missing.push('NEXT_PUBLIC_APP_URL');
  }
  return missing;
}

export function buildGoogleAuthUrl(state: GoogleOAuthState, origin?: string) {
  const redirectUri = getGoogleRedirectUri(origin);
  const missingConfig = getMissingGoogleConfig(origin);

  if (missingConfig.length > 0) {
    return { success: false as const, missingConfig, redirectUri };
  }

  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set('client_id', process.env.GOOGLE_CLIENT_ID!);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', GOOGLE_WORKSPACE_SCOPES.join(' '));
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('include_granted_scopes', 'true');
  url.searchParams.set('state', encodeGoogleState(state));

  return { success: true as const, url: url.toString(), redirectUri };
}

export async function exchangeGoogleCode(code: string, origin?: string): Promise<GoogleTokenResponse> {
  const redirectUri = getGoogleRedirectUri(origin);
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!response.ok) {
    throw new Error(`Google no pudo conectar la cuenta: ${await response.text()}`);
  }

  return response.json() as Promise<GoogleTokenResponse>;
}

export async function refreshGoogleAccount(account: GoogleWorkspaceAccount): Promise<GoogleWorkspaceAccount> {
  if (!account.refreshToken) {
    if (account.kind === 'company' && hasServiceAccountKey()) {
      const saToken = await getServiceAccountAccessToken();
      if (saToken) {
        return {
          ...account,
          accessToken: saToken,
          status: 'connected',
          expiresAt: new Date(Date.now() + 3500 * 1000).toISOString(),
          updatedAt: new Date().toISOString(),
          lastError: undefined,
        };
      }
    }
    return { ...account, status: 'needs_reconnect', lastError: 'Google pide volver a conectar esta cuenta.' };
  }

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
      refresh_token: account.refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!response.ok) {
    if (account.kind === 'company' && hasServiceAccountKey()) {
      const saToken = await getServiceAccountAccessToken();
      if (saToken) {
        return {
          ...account,
          accessToken: saToken,
          status: 'connected',
          expiresAt: new Date(Date.now() + 3500 * 1000).toISOString(),
          updatedAt: new Date().toISOString(),
          lastError: undefined,
        };
      }
    }
    return {
      ...account,
      status: 'needs_reconnect',
      updatedAt: new Date().toISOString(),
      lastError: await response.text(),
    };
  }

  const token = (await response.json()) as GoogleTokenResponse;
  return accountFromToken(account.kind, token, {
    existing: account,
    employeeId: account.employeeId,
    email: account.email,
    calendarId: account.calendarId,
  });
}

export async function getGoogleUserEmail(accessToken: string): Promise<string | undefined> {
  const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) return undefined;
  const profile = (await response.json()) as { email?: string };
  return profile.email;
}

export function accountFromToken(
  kind: GoogleWorkspaceAccountKind,
  token: GoogleTokenResponse,
  options: {
    existing?: GoogleWorkspaceAccount;
    employeeId?: string;
    email?: string;
    calendarId?: string;
  } = {}
): GoogleWorkspaceAccount {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ((token.expires_in || 3600) - 60) * 1000).toISOString();
  const id = kind === 'company' ? 'company' : `employee_${options.employeeId || options.existing?.employeeId || 'unknown'}`;

  return {
    id,
    kind,
    employeeId: options.employeeId || options.existing?.employeeId,
    email: options.email || options.existing?.email,
    calendarId: options.calendarId || options.existing?.calendarId || process.env.GOOGLE_WORKSPACE_CALENDAR_ID || 'primary',
    accessToken: token.access_token || options.existing?.accessToken || '',
    refreshToken: token.refresh_token || options.existing?.refreshToken,
    scope: token.scope || options.existing?.scope,
    tokenType: token.token_type || options.existing?.tokenType,
    expiresAt,
    connectedAt: options.existing?.connectedAt || now.toISOString(),
    updatedAt: now.toISOString(),
    status: 'connected',
    lastError: undefined,
  };
}

export async function ensureFreshGoogleAccount(account: GoogleWorkspaceAccount) {
  const expiresAt = account.expiresAt ? new Date(account.expiresAt).getTime() : 0;
  if (expiresAt && expiresAt > Date.now() + 120000 && account.accessToken) {
    return account;
  }
  return refreshGoogleAccount(account);
}

export function hasGoogleContactsScope(account?: { scope?: string }) {
  return Boolean(account?.scope?.split(/\s+/).includes(GOOGLE_CONTACTS_SCOPE));
}

function normalizeContactEmail(value?: string) {
  return value?.trim().toLowerCase() || '';
}

function normalizeContactPhone(value?: string) {
  return (value || '').replace(/\D/g, '').slice(-9);
}

function normalizeContactName(value?: string) {
  return value?.trim().toLowerCase().replace(/\s+/g, ' ') || '';
}

async function fetchGooglePeople(url: string | URL, init?: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GOOGLE_PEOPLE_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export async function upsertGoogleContact(
  account: GoogleWorkspaceAccount,
  input: GoogleContactInput,
): Promise<GoogleContactSyncResult> {
  await exigirQueNoSalgaAfuera();
  if (!hasGoogleContactsScope(account)) {
    throw new Error('Vuelve a conectar Google Workspace para habilitar la sincronizacion de contactos.');
  }

  const email = normalizeContactEmail(input.email);
  const phone = normalizeContactPhone(input.phone);
  const name = normalizeContactName(input.name);
  const query = email || input.phone?.trim() || input.name.trim();
  const searchUrl = new URL(`${GOOGLE_PEOPLE_API}/people:searchContacts`);
  searchUrl.searchParams.set('query', query);
  searchUrl.searchParams.set('readMask', 'names,emailAddresses,phoneNumbers');
  searchUrl.searchParams.set('pageSize', '30');

  const searchResponse = await fetchGooglePeople(searchUrl, {
    headers: { Authorization: `Bearer ${account.accessToken}` },
    cache: 'no-store',
  });
  if (!searchResponse.ok) {
    throw new Error(`Google Contacts no pudo buscar el contacto: ${await searchResponse.text()}`);
  }

  const searchData = await searchResponse.json() as {
    results?: Array<{
      person?: {
        resourceName?: string;
        names?: Array<{ displayName?: string; givenName?: string }>;
        emailAddresses?: Array<{ value?: string }>;
        phoneNumbers?: Array<{ value?: string }>;
      };
    }>;
  };
  const existing = searchData.results
    ?.map((result) => result.person)
    .find((person) => {
      const sameEmail = email && person?.emailAddresses?.some((item) => normalizeContactEmail(item.value) === email);
      const samePhone = phone && person?.phoneNumbers?.some((item) => normalizeContactPhone(item.value) === phone);
      const sameName = !email && !phone && name && person?.names?.some((item) => (
        normalizeContactName(item.displayName || item.givenName) === name
      ));
      return Boolean(sameEmail || samePhone || sameName);
    });

  if (existing?.resourceName) {
    return { created: false, resourceName: existing.resourceName };
  }

  const createResponse = await fetchGooglePeople(`${GOOGLE_PEOPLE_API}/people:createContact`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${account.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      names: [{ givenName: input.name.trim() }],
      emailAddresses: email ? [{ value: email }] : [],
      phoneNumbers: input.phone?.trim() ? [{ value: input.phone.trim() }] : [],
      organizations: input.organization ? [{ name: input.organization }] : [],
      biographies: input.notes ? [{ value: input.notes, contentType: 'TEXT_PLAIN' }] : [],
    }),
  });
  if (!createResponse.ok) {
    throw new Error(`Google Contacts no pudo crear el contacto: ${await createResponse.text()}`);
  }

  const created = await createResponse.json() as { resourceName?: string };
  if (!created.resourceName) {
    throw new Error('Google Contacts no devolvio el identificador del contacto creado.');
  }
  return { created: true, resourceName: created.resourceName };
}

export function getFiestaTitle(fiesta: FiestaEnPlanificacion) {
  const cfg = fiesta.configuracion || {};
  return (
    cfg.nombreEvento ||
    `${cfg.tipoCelebracion || 'Evento'} ${cfg.protagonista1Nombre ? `de ${cfg.protagonista1Nombre}` : ''}`.trim() ||
    'Evento AK'
  );
}

export function getFiestaTimes(fiesta: FiestaEnPlanificacion) {
  const raw = fiesta.configuracion?.fechaEvento;
  let start: Date;
  if (raw) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
      // Fecha sin hora: default a las 21:00 de Uruguay (GMT-3)
      start = new Date(`${raw.trim()}T21:00:00-03:00`);
    } else {
      start = new Date(raw);
    }
  } else {
    start = new Date();
  }
  // Si la fecha no se entiende, ANTES se usaba la de hoy y se creaba un evento
  // fantasma en la agenda del dueno, con el nombre de la fiesta y un dia que no
  // era ninguno. Ahora se avisa con `fechaValida` en falso y quien sincroniza
  // no crea nada.
  const fechaValida = Boolean(raw) && !Number.isNaN(start.getTime());
  const safeStart = fechaValida ? start : new Date();
  const end = new Date(safeStart.getTime() + 6 * 60 * 60 * 1000);
  return { start, safeStart, end, fechaValida };
}

export function getRoleName(roles: Rol[], roleId?: string) {
  return roles.find((role) => role.id === roleId)?.nombre || 'Rol a confirmar';
}

export function getEmployeeEmail(employee?: Empleado | null) {
  return employee?.googleWorkspaceEmail || employee?.email || undefined;
}

function compactLines(lines: Array<string | undefined | false | null>) {
  return lines.filter(Boolean).join('\n');
}

export function buildCompanyCalendarEvent(
  fiesta: FiestaEnPlanificacion,
  assignments: Array<{ employee?: Empleado; roleName: string; item: PersonalAsignadoDetalleStorage }>
): GoogleWorkspaceEventInput {
  const cfg = fiesta.configuracion || {};
  const { safeStart, end } = getFiestaTimes(fiesta);
  const attendees = assignments
    .map((assignment) => getEmployeeEmail(assignment.employee))
    .filter((email): email is string => Boolean(email));

  return {
    summary: `[AK] ${getFiestaTitle(fiesta)}`,
    location: [cfg.nombreLugar, cfg.direccionLugar].filter(Boolean).join(' - '),
    startIso: safeStart.toISOString(),
    endIso: end.toISOString(),
    attendees,
    description: compactLines([
      `Fiesta: ${getFiestaTitle(fiesta)}`,
      cfg.tipoCelebracion ? `Tipo: ${cfg.tipoCelebracion}` : undefined,
      cfg.invitadosEstimados ? `Invitados estimados: ${cfg.invitadosEstimados}` : undefined,
      cfg.nombreLugar ? `Lugar: ${cfg.nombreLugar}` : undefined,
      cfg.direccionLugar ? `Direccion: ${cfg.direccionLugar}` : undefined,
      cfg.googleMapsUrl ? `Mapa: ${cfg.googleMapsUrl}` : undefined,
      '',
      'Personal asignado:',
      assignments.length
        ? assignments.map((assignment) => `- ${assignment.employee?.nombre || 'Sin empleado'}: ${assignment.roleName}`).join('\n')
        : '- Todavia no hay personal asignado.',
      '',
      'Este evento fue sincronizado desde AK Producciones.',
      `AK_FIESTA_ID: ${fiesta.id}`,
    ]),
  };
}

export function buildEmployeeCalendarEvent(
  fiesta: FiestaEnPlanificacion,
  employee: Empleado,
  roleName: string,
  assignment: PersonalAsignadoDetalleStorage
): GoogleWorkspaceEventInput {
  const cfg = fiesta.configuracion || {};
  const { safeStart, end } = getFiestaTimes(fiesta);
  return {
    summary: `[AK] ${roleName} - ${getFiestaTitle(fiesta)}`,
    location: [cfg.nombreLugar, cfg.direccionLugar].filter(Boolean).join(' - '),
    startIso: safeStart.toISOString(),
    endIso: end.toISOString(),
    description: compactLines([
      `Hola ${employee.nombre}, esta es tu asignacion para AK Producciones.`,
      '',
      `Fiesta: ${getFiestaTitle(fiesta)}`,
      `Rol: ${roleName}`,
      assignment.eventSalary ? `Pago del evento: ${assignment.eventSalary}` : undefined,
      cfg.invitadosEstimados ? `Invitados estimados: ${cfg.invitadosEstimados}` : undefined,
      cfg.nombreLugar ? `Lugar: ${cfg.nombreLugar}` : undefined,
      cfg.direccionLugar ? `Direccion: ${cfg.direccionLugar}` : undefined,
      cfg.googleMapsUrl ? `Mapa: ${cfg.googleMapsUrl}` : undefined,
      '',
      'Cualquier cambio queda registrado en tu pagina personal de AK.',
      `AK_FIESTA_ID: ${fiesta.id}`,
    ]),
  };
}

function escapeHtml(value?: string | number | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildStaffEmailHtml(
  fiesta: FiestaEnPlanificacion,
  employee: Empleado,
  roleName: string,
  assignment: PersonalAsignadoDetalleStorage
) {
  const cfg = fiesta.configuracion || {};
  const { safeStart } = getFiestaTimes(fiesta);
  const dateLabel = new Intl.DateTimeFormat('es-UY', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: MONTEVIDEO_TZ,
  }).format(safeStart);

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#111827">
      <h2 style="color:#b91c1c;margin-bottom:8px">Nueva asignacion AK</h2>
      <p>Hola ${escapeHtml(employee.nombre)}, tenes una fiesta asignada.</p>
      <ul>
        <li><strong>Fiesta:</strong> ${escapeHtml(getFiestaTitle(fiesta))}</li>
        <li><strong>Fecha:</strong> ${escapeHtml(dateLabel)}</li>
        <li><strong>Rol:</strong> ${escapeHtml(roleName)}</li>
        ${cfg.nombreLugar ? `<li><strong>Lugar:</strong> ${escapeHtml(cfg.nombreLugar)}</li>` : ''}
        ${cfg.direccionLugar ? `<li><strong>Direccion:</strong> ${escapeHtml(cfg.direccionLugar)}</li>` : ''}
        ${assignment.eventSalary ? `<li><strong>Pago del evento:</strong> ${escapeHtml(assignment.eventSalary)}</li>` : ''}
      </ul>
      <p>Si hay un cambio de fecha o de rol, AK te vuelve a avisar.</p>
    </div>
  `;
}

function toCalendarApiEvent(input: GoogleWorkspaceEventInput) {
  return {
    summary: input.summary,
    description: input.description,
    location: input.location,
    start: { dateTime: input.startIso, timeZone: MONTEVIDEO_TZ },
    end: { dateTime: input.endIso, timeZone: MONTEVIDEO_TZ },
    attendees: input.attendees?.map((email) => ({ email })),
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'email', minutes: 24 * 60 },
        { method: 'popup', minutes: 180 },
      ],
    },
  };
}

function buildDeterministicCalendarEventId(input: GoogleWorkspaceEventInput): string {
  const crypto = require('crypto') as typeof import('crypto');
  const raw = [
    String(input.summary || '').trim().toLowerCase(),
    String(input.startIso || '').trim(),
    ...(Array.isArray(input.attendees) ? input.attendees.map((a) => String(a || '').trim().toLowerCase()).sort() : []),
  ].join('|');
  // Base32hex-safe lowercase hex characters ('0'-'9', 'a'-'f') accepted by Google Calendar event id.
  return `akreunion${crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24)}`;
}

export async function upsertGoogleCalendarEvent(
  account: GoogleWorkspaceAccount,
  input: GoogleWorkspaceEventInput,
  existingEventId?: string
) {
  await exigirQueNoSalgaAfuera();
  const calendarId = encodeURIComponent(account.calendarId || 'primary');
  const sendUpdates = process.env.GOOGLE_WORKSPACE_SEND_UPDATES || 'all';
  const eventId = existingEventId || buildDeterministicCalendarEventId(input);
  const eventBody = {
    ...toCalendarApiEvent(input),
    ...(!existingEventId ? { id: eventId } : {}),
  };
  const url = existingEventId
    ? `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events/${encodeURIComponent(existingEventId)}?sendUpdates=${sendUpdates}`
    : `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events?sendUpdates=${sendUpdates}`;

  const response = await fetch(url, {
    method: existingEventId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${account.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(eventBody),
  });

  if (!existingEventId && response.status === 409) {
    const patchRes = await fetch(
      `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events/${encodeURIComponent(eventId)}?sendUpdates=${sendUpdates}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${account.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(toCalendarApiEvent(input)),
      },
    );
    if (!patchRes.ok) {
      throw new Error(await patchRes.text());
    }
    return (await patchRes.json()) as { id: string; htmlLink?: string };
  }

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return (await response.json()) as { id: string; htmlLink?: string };
}

export async function sendGoogleGmailMessage(
  account: GoogleWorkspaceAccount,
  to: string,
  subject: string,
  html: string,
  attachment?: { filename: string; content: string; contentType?: string }
) {
  await exigirQueNoSalgaAfuera();
  let rawMessage: string;
  if (!attachment) {
    rawMessage = [
      `To: ${to}`,
      `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      '',
      html,
    ].join('\r\n');
  } else {
    const boundary = `boundary_${Date.now().toString(16)}`;
    const encodedAttachment = Buffer.from(attachment.content, 'utf8').toString('base64');
    const contentType = attachment.contentType || 'text/csv; charset=UTF-8';
    rawMessage = [
      `To: ${to}`,
      `Subject: =?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      '',
      html,
      '',
      `--${boundary}`,
      `Content-Type: ${contentType}; name="${attachment.filename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${attachment.filename}"`,
      '',
      encodedAttachment,
      `--${boundary}--`,
    ].join('\r\n');
  }

  const response = await fetch(`${GOOGLE_GMAIL_API}/users/me/messages/send`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${account.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: base64UrlEncode(rawMessage) }),
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return response.json() as Promise<{ id: string }>;
}

type GoogleCalendarListItem = {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
};

function normalizeCalendarIdentityText(value?: string) {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function calendarPointMatches(point: GoogleCalendarListItem['start'], expectedIso?: string) {
  if (!expectedIso || !point) return false;
  const actual = point.dateTime || (point.date ? `${point.date}T00:00:00-03:00` : '');
  if (!actual) return false;
  const actualTime = new Date(actual).getTime();
  const expectedTime = new Date(expectedIso).getTime();
  if (!Number.isFinite(actualTime) || !Number.isFinite(expectedTime)) return false;
  return Math.abs(actualTime - expectedTime) < 60_000;
}

function calendarLocationMatches(actual?: string, expected?: string) {
  if (!expected) return true;
  return normalizeCalendarIdentityText(actual) === normalizeCalendarIdentityText(expected);
}

export async function findExistingGoogleCalendarEvent(
  account: GoogleWorkspaceAccount,
  dateStr: string,
  queryText: string,
  fiestaId: string,
  expectedEvent?: Pick<GoogleWorkspaceEventInput, 'summary' | 'startIso' | 'endIso' | 'location'>
): Promise<string | null> {
  try {
    const calendarId = encodeURIComponent(account.calendarId || 'primary');

    // PRIMERO: buscar la fiesta en TODA la agenda, no solo en el dia.
    //
    // Antes se buscaba unicamente dentro del dia de la fecha nueva, y eso dejaba
    // la agenda del dueno sucia de dos formas: si a una fiesta se le cambiaba la
    // fecha, el evento viejo quedaba clavado en la fecha vieja (una fecha "que no
    // era", con el nombre de la fiesta), y ademas se creaba uno nuevo en la fecha
    // nueva, o sea duplicado. Buscando por el numero de la fiesta en un rango
    // ancho se encuentra el que ya existe y se lo MUEVE, en vez de crear otro.
    const marca = `AK_FIESTA_ID: ${fiestaId}`;
    const anchoMin = new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000).toISOString();
    const anchoMax = new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000).toISOString();
    const urlAncha = `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events`
      + `?timeMin=${encodeURIComponent(anchoMin)}&timeMax=${encodeURIComponent(anchoMax)}`
      + `&singleEvents=true&maxResults=2500&q=${encodeURIComponent(fiestaId)}`;
    const anchura = await fetch(urlAncha, {
      headers: { Authorization: `Bearer ${account.accessToken}` },
    });
    if (anchura.ok) {
      const datosAnchos = await anchura.json() as { items?: GoogleCalendarListItem[] };
      const yaEsta = (datosAnchos.items || []).find((item) => item.description?.includes(marca));
      if (yaEsta) return yaEsta.id;
    }

    // Cover the full day in Uruguay time zone (-03:00)
    const timeMin = encodeURIComponent(new Date(`${dateStr}T00:00:00-03:00`).toISOString());
    const timeMax = encodeURIComponent(new Date(`${dateStr}T23:59:59-03:00`).toISOString());

    const url = `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events?timeMin=${timeMin}&timeMax=${timeMax}&singleEvents=true`;
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${account.accessToken}`,
      },
    });

    if (!response.ok) {
      console.warn('[findExistingGoogleCalendarEvent] Google Calendar API error:', await response.text());
      return null;
    }

    const data = await response.json() as { items?: GoogleCalendarListItem[] };
    if (!data.items || data.items.length === 0) return null;

    // 1. First priority: exact match on AK_FIESTA_ID in description
    for (const item of data.items) {
      if (item.description?.includes(`AK_FIESTA_ID: ${fiestaId}`)) {
        return item.id;
      }
    }

    // 2. Second priority: advanced match based on expectedEvent properties (introduced in origin/main)
    if (expectedEvent && expectedEvent.startIso) {
      const expectedSummary = normalizeCalendarIdentityText(expectedEvent.summary || queryText);
      if (expectedSummary) {
        for (const item of data.items) {
          const summaryMatches = normalizeCalendarIdentityText(item.summary) === expectedSummary;
          if (!summaryMatches) continue;
          if (!calendarPointMatches(item.start, expectedEvent.startIso)) continue;
          if (expectedEvent.endIso && !calendarPointMatches(item.end, expectedEvent.endIso)) continue;
          if (!calendarLocationMatches(item.location, expectedEvent.location)) continue;
          return item.id;
        }
      }
    }

    // 3. Third priority (fallback): exact match on queryText (protagonist/client name) in summary
    const cleanQuery = normalizeCalendarIdentityText(queryText);
    if (cleanQuery) {
      for (const item of data.items) {
        if (normalizeCalendarIdentityText(item.summary) === cleanQuery) {
          return item.id;
        }
      }
    }

    return null;
  } catch (error) {
    console.error('[findExistingGoogleCalendarEvent] Exception:', error);
    return null;
  }
}

/** Un evento de la agenda que puso la app, ya identificado. */
export type EventoDeAkEnLaAgenda = {
  id: string;
  titulo: string;
  fiestaId: string;
  cuando: string;
};

/**
 * Trae todos los eventos que puso la app en la agenda, de dos años para atrás a
 * dos para adelante. Se reconocen por la marca `AK_FIESTA_ID:` que la app deja
 * en la descripción, así que **nunca toca un evento personal del dueño**.
 */
export async function listarEventosDeAkEnLaAgenda(
  account: GoogleWorkspaceAccount,
): Promise<EventoDeAkEnLaAgenda[]> {
  const calendarId = encodeURIComponent(account.calendarId || 'primary');
  const desde = new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000).toISOString();
  const hasta = new Date(Date.now() + 2 * 365 * 24 * 60 * 60 * 1000).toISOString();
  const encontrados: EventoDeAkEnLaAgenda[] = [];
  let pageToken: string | undefined;

  do {
    const url = `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events`
      + `?timeMin=${encodeURIComponent(desde)}&timeMax=${encodeURIComponent(hasta)}`
      + `&singleEvents=true&maxResults=2500`
      + (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
    const respuesta = await fetch(url, { headers: { Authorization: `Bearer ${account.accessToken}` } });
    if (!respuesta.ok) throw new Error(await respuesta.text());
    const datos = await respuesta.json() as { items?: GoogleCalendarListItem[]; nextPageToken?: string };

    for (const item of datos.items || []) {
      const marca = item.description?.match(/AK_FIESTA_ID:\s*(\S+)/);
      if (!marca) continue;
      encontrados.push({
        id: item.id,
        titulo: item.summary || '(sin titulo)',
        fiestaId: marca[1],
        cuando: item.start?.dateTime || item.start?.date || '',
      });
    }
    pageToken = datos.nextPageToken;
  } while (pageToken);

  return encontrados;
}

/** Borra un evento de la agenda. Sólo se usa con eventos que puso la app. */
export async function borrarEventoDeLaAgenda(
  account: GoogleWorkspaceAccount,
  eventId: string,
): Promise<void> {
  await exigirQueNoSalgaAfuera();
  const calendarId = encodeURIComponent(account.calendarId || 'primary');
  const url = `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events/${encodeURIComponent(eventId)}?sendUpdates=none`;
  const respuesta = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${account.accessToken}` },
  });
  // 410 = ya estaba borrado. No es un error para lo que nos importa.
  if (!respuesta.ok && respuesta.status !== 404 && respuesta.status !== 410) {
    throw new Error(await respuesta.text());
  }
}

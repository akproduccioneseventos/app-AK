/** @jest-environment node */
import crypto from 'crypto';

let memoryCookies: Record<string, string> = {};

jest.mock('next/headers', () => ({
  cookies: jest.fn(async () => ({
    get: (n: string) => (memoryCookies[n] ? { name: n, value: memoryCookies[n] } : undefined),
    set: (nameOrObj: any, val?: string) => {
      if (typeof nameOrObj === 'object' && nameOrObj !== null) {
        memoryCookies[nameOrObj.name] = nameOrObj.value;
      } else if (typeof nameOrObj === 'string' && val !== undefined) {
        memoryCookies[nameOrObj] = val;
      }
    },
    delete: (n: string) => { delete memoryCookies[n]; }
  })),
}));

jest.mock('@/app/actions/notifications', () => ({
  createNotification: jest.fn(async () => ({ success: true })),
}));

jest.mock('@/lib/data-service', () => ({
  readData: jest.fn(async () => []),
  writeData: jest.fn(async () => undefined),
}));

jest.mock('@/lib/auth/diagnostico-acceso', () => ({
  diagnosticarAcceso: jest.fn(async () => undefined),
}));

let activeMockUser = {
  id: 'admin-doc-1',
  email: 'akproduccionessalto@gmail.com',
  role: 'admin',
  perfil: 'dueno',
  versionDeSesion: 4,
  passwordHash: crypto.createHash('sha256').update('MasterPassword123!').digest('hex'),
};

let appSettingsData = {
  passwordHash: crypto.createHash('sha256').update('ClaveGuardadaEnAuth2026!').digest('hex'),
  resetCodeHash: crypto.createHash('sha256').update('123456').digest('hex'),
  resetCodeExpiresAt: new Date(Date.now() + 3600000).toISOString(),
};

jest.mock('@/lib/firebase/server', () => ({
  dbAdmin: {
    collection: jest.fn((name: string) => {
      if (name === 'users') {
        return {
          doc: jest.fn((id: string) => ({
            get: jest.fn(async () => ({
              exists: id === activeMockUser.id,
              id: activeMockUser.id,
              data: () => (id === activeMockUser.id ? activeMockUser : undefined),
            })),
            update: jest.fn(async (patch: any) => {
              Object.assign(activeMockUser, patch);
              return {};
            }),
          })),
          where: jest.fn((field: string, op: string, val: any) => ({
            limit: jest.fn(() => ({
              get: jest.fn(async () => {
                let match = false;
                if (field === 'email') match = (activeMockUser.email === val);
                if (field === 'role') match = (activeMockUser.role === val);
                return {
                  empty: !match,
                  docs: match ? [{
                    id: activeMockUser.id,
                    data: () => activeMockUser,
                    ref: {
                      update: jest.fn(async (p: any) => {
                        Object.assign(activeMockUser, p);
                      })
                    }
                  }] : []
                };
              }),
            })),
          })),
          limit: jest.fn(() => ({
            get: jest.fn(async () => ({
              empty: false,
              docs: [{ id: activeMockUser.id, data: () => activeMockUser }]
            })),
          })),
          add: jest.fn(async () => ({ id: 'created-admin-doc' })),
        };
      }
      if (name === 'app-settings') {
        return {
          doc: jest.fn(() => ({
            get: jest.fn(async () => ({
              exists: true,
              data: () => ({ ...appSettingsData })
            })),
            set: jest.fn(async (patch: any) => {
              Object.assign(appSettingsData, patch);
            })
          })),
        };
      }
      return {
        doc: jest.fn(() => ({
          get: jest.fn(async () => ({ exists: false, data: () => undefined })),
          set: jest.fn(async () => ({})),
          update: jest.fn(async () => ({})),
        })),
      };
    }),
  },
}));

import { requireSession, clearSessionCache } from '@/lib/auth/require-session';
import { loginWithPassword, resetPasswordWithCode } from '@/app/actions/simple-auth';
import { loginUser } from '@/app/actions/auth';
import { isPublicPath, isPublicPathPrefix, esRutaPrivadaDelEquipo } from '@/lib/auth/public-paths';

describe('El ingreso con clave no te saca', () => {
  beforeEach(() => {
    memoryCookies = {};
    clearSessionCache();
  });

  it('1) loginWithPassword con MasterPassword123!', async () => {
    activeMockUser = {
      id: 'admin-doc-1',
      email: 'akproduccionessalto@gmail.com',
      role: 'admin',
      perfil: 'dueno',
      versionDeSesion: 4,
      passwordHash: crypto.createHash('sha256').update('MasterPassword123!').digest('hex'),
    };
    process.env.APP_MASTER_PASSWORD = 'MasterPassword123!';

    const res = await loginWithPassword('MasterPassword123!');
    expect(res.success).toBe(true);

    clearSessionCache();
    const session = await requireSession();
    expect(session.ok).toBe(true);
    if (session.ok) {
      expect(session.user.userId).toBe('admin-doc-1');
      expect(session.user.versionDeSesion).toBe(4);
    }
  });

  it('2) resetPasswordWithCode con 123456', async () => {
    activeMockUser = {
      id: 'admin-doc-1',
      email: 'akproduccionessalto@gmail.com',
      role: 'admin',
      perfil: 'dueno',
      versionDeSesion: 4,
      passwordHash: crypto.createHash('sha256').update('MasterPassword123!').digest('hex'),
    };
    appSettingsData.resetCodeHash = crypto.createHash('sha256').update('123456').digest('hex');
    appSettingsData.resetCodeExpiresAt = new Date(Date.now() + 3600000).toISOString();

    const res = await resetPasswordWithCode('123456', 'ClaveNueva2026!');
    expect(res.success).toBe(true);

    clearSessionCache();
    const session = await requireSession();
    expect(session.ok).toBe(true);
    if (session.ok) {
      expect(session.user.userId).toBe('admin-doc-1');
    }
  });

  it('3) loginUser cuando passwordHash es undefined', async () => {
    // Admin con clave guardada en app-settings
    activeMockUser = {
      id: 'admin-doc-2',
      email: 'akproduccionessalto@gmail.com',
      role: 'admin',
      perfil: 'dueno',
      versionDeSesion: 1,
      passwordHash: '' as any,
    };
    appSettingsData.passwordHash = crypto.createHash('sha256').update('ClaveGuardadaEnAuth2026!').digest('hex');

    const adminRes = await loginUser('akproduccionessalto@gmail.com', 'ClaveGuardadaEnAuth2026!');
    expect(adminRes.success).toBe(true);

    // Usuario común con passwordHash undefined falla
    activeMockUser = {
      id: 'user-doc-1',
      email: 'usuario@correo.com',
      role: 'user',
      perfil: 'operador',
      versionDeSesion: 1,
      passwordHash: undefined as any,
    };
    const userRes = await loginUser('usuario@correo.com', 'Qualquiera');
    expect(userRes.success).toBe(false);
  });

  it('4) loginUser con APP_MASTER_PASSWORD y admin-doc-3', async () => {
    activeMockUser = {
      id: 'admin-doc-3',
      email: 'akproduccionessalto@gmail.com',
      role: 'admin',
      perfil: 'dueno',
      versionDeSesion: 3,
      passwordHash: crypto.createHash('sha256').update('MasterPassword123!').digest('hex'),
    };
    process.env.APP_MASTER_PASSWORD = 'MasterPassword123!';

    const res = await loginUser('akproduccionessalto@gmail.com', 'MasterPassword123!', true);
    expect(res.success).toBe(true);

    clearSessionCache();
    const session = await requireSession();
    expect(session.ok).toBe(true);
    if (session.ok) {
      expect(session.user.userId).toBe('admin-doc-3');
      expect(session.user.versionDeSesion).toBe(3);
    }
  });

  it('5) validacion de rutas publicas y privadas', async () => {
    expect(isPublicPath('/api/simulador/medicion')).toBe(true);
    expect(isPublicPathPrefix('/api/simulador/medicion')).toBe(false);
    expect(esRutaPrivadaDelEquipo('/api/simulador/medicion')).toBe(false);
  });
});

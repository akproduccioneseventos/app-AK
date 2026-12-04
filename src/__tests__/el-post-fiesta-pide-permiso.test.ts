/** @jest-environment node */

let cookieToken: string | undefined;

const mockSaveAgentLearning = jest.fn(async () => undefined);
const mockCreateNotification = jest.fn(async () => ({ success: true }));
const mockCoreGenerate = jest.fn(async () => ({
  success: true,
  testimonyMessage: 'Gracias',
  photoMessage: 'Fotos',
  socialPostIdea: 'Post',
}));

jest.mock('server-only', () => ({}));
jest.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      if (name === 'ak_session' && cookieToken !== undefined) {
        return { name: 'ak_session', value: cookieToken };
      }
      return undefined;
    },
  }),
}));
jest.mock('@/lib/firebase/server', () => ({ dbAdmin: null, authAdmin: null }));
jest.mock('@/app/actions/fiesta/fiesta.actions', () => ({
  getFiestaById: jest.fn(async () => ({
    id: 'fiesta-post-1',
    configuracion: { nombreEvento: 'Cumple 15', clienteNombre: 'Laura' },
    tareas: [],
  })),
  getAllFiestas: jest.fn(async () => []),
}));
jest.mock('@/lib/multiagent/memory-store', () => ({
  saveAgentLearning: (...args: unknown[]) => mockSaveAgentLearning(...args),
}));
jest.mock('@/lib/notifications/create-notification', () => ({
  createNotification: (...args: unknown[]) => mockCreateNotification(...args),
}));
jest.mock('@/lib/post-event/post-event-core', () => ({
  generateAiPostEventMaterial: (...args: unknown[]) => mockCoreGenerate(...args),
}));

import { createSignedSessionToken } from '@/lib/auth/session-token';
import { clearSessionCache } from '@/lib/auth/require-session';
import {
  createPostEventPackage,
  generateAiPostEventMaterial,
} from '@/app/actions/post-event-intelligence';

describe('Orden 384 B6 — El post-fiesta pide permiso (CRM u Organización), no sólo sesión', () => {
  beforeAll(() => {
    process.env.AK_SESSION_SECRET = 'qa384-post-fiesta-secret-local-ficticio-20261203';
  });

  afterAll(() => {
    delete process.env.AK_SESSION_SECRET;
  });

  beforeEach(() => {
    cookieToken = undefined;
    clearSessionCache();
    jest.clearAllMocks();
  });

  async function firmarConPerfil(perfil: string) {
    cookieToken = await createSignedSessionToken({
      userId: `user-${perfil}`,
      email: `${perfil}@ak.invalid`,
      role: 'user',
      perfil,
    });
  }

  it('con perfil personal, createPostEventPackage falla y no guarda memorias ni manda aviso', async () => {
    await firmarConPerfil('personal');

    await expect(createPostEventPackage('fiesta-post-1')).rejects.toThrow(/no tiene acceso/i);
    expect(mockSaveAgentLearning).not.toHaveBeenCalled();
    expect(mockCreateNotification).not.toHaveBeenCalled();
  });

  it('con perfil personal, generateAiPostEventMaterial falla con la respuesta esperada y no llama a la IA', async () => {
    await firmarConPerfil('personal');

    const res = await generateAiPostEventMaterial({
      eventName: 'Cumple 15',
      clientName: 'Laura',
      eventType: '15 años',
      score: 90,
      pendingTasks: 0,
    });

    expect(res).toEqual({
      success: false,
      testimonyMessage: '',
      photoMessage: '',
      socialPostIdea: '',
      error: 'Sesion no autorizada.',
    });
    expect(mockCoreGenerate).not.toHaveBeenCalled();
  });

  it('con perfil secretaria (tiene CRM y Organización), ambas acciones funcionan', async () => {
    await firmarConPerfil('secretaria');

    const pkg = await createPostEventPackage('fiesta-post-1');
    expect(pkg.success).toBe(true);
    expect(mockSaveAgentLearning).toHaveBeenCalledTimes(3);
    expect(mockCreateNotification).toHaveBeenCalledTimes(1);

    const ai = await generateAiPostEventMaterial({
      eventName: 'Cumple 15',
      clientName: 'Laura',
      eventType: '15 años',
      score: 90,
      pendingTasks: 0,
    });
    expect(ai.success).toBe(true);
    expect(mockCoreGenerate).toHaveBeenCalledTimes(1);
  });
});

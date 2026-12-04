/**
 * @jest-environment jsdom
 */
jest.mock('server-only', () => ({}), { virtual: true });
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/auth/require-session', () => ({
  requireAppSession: jest.fn(async () => ({ userId: 'staff-1', perfil: 'dueno' })),
}));
jest.mock('@/lib/auth/event-access', () => ({
  requireEventPermission: jest.fn(),
}));
jest.mock('@/lib/fiesta/get-fiesta-raw', () => ({
  getFiestaByIdRaw: jest.fn(),
}));
jest.mock('@/app/actions/fiesta/fiesta.actions', () => ({
  getFiestaById: jest.fn(),
  saveFiesta: jest.fn(),
}));
jest.mock('@/lib/fiesta/actualizar-fiesta', () => ({
  actualizarFiesta: jest.fn(),
}));
jest.mock('@/app/actions/social-gallery', () => ({
  createSocialMediaPostFromUrlForStation: jest.fn(),
}));
jest.mock('@/lib/firebase/storage', () => ({
  uploadToStorage: jest.fn(),
}));
jest.mock('@/lib/social-fiesta/content-safety-ai', () => ({
  checkImageSafety: jest.fn(async () => ({ safe: true, reason: 'clean' })),
}));
jest.mock('@/lib/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
}));

import { saveEntretenimientoFiesta } from '@/app/actions/fiesta/entretenimiento.actions';
import { calcularDiferenciaEntretenimiento } from '@/components/fiestas/panels/entretenimiento';
import { requireEventPermission } from '@/lib/auth/event-access';
import { actualizarFiesta } from '@/lib/fiesta/actualizar-fiesta';
import type { FiestaEnPlanificacion } from '@/types/fiesta';

const mockRequireEventPermission = requireEventPermission as jest.MockedFunction<typeof requireEventPermission>;
const mockActualizarFiesta = actualizarFiesta as jest.MockedFunction<typeof actualizarFiesta>;

function clonar<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

describe('Orden 385 B5 — Guardar Entretenimiento no pisa lo que cambió otro usuario', () => {
  it('B desactiva Espejo, A guarda otro cambio: envía sólo su diff y Espejo sigue desactivado', async () => {
    let dbFiesta: FiestaEnPlanificacion = {
      id: 'fiesta-385-ent',
      configuracion: { nombreEvento: 'XV Valentina', fechaEvento: '2026-12-10' } as any,
      others: {
        entretenimiento: {
          eventName: 'XV Valentina',
          eventHashtag: '#XVValentina',
          galleryUrl: 'https://ak.uy/galeria',
          modules: {
            fotocabina: {
              id: 'fotocabina',
              title: 'Cabina Inicial',
              enabled: true,
              countdownSeconds: 3,
              media: [],
            },
            espejoMagicoFoto: {
              id: 'espejoMagicoFoto',
              title: 'Espejo Mágico Foto',
              enabled: true,
              countdownSeconds: 4,
              media: [],
            },
          },
        },
      },
    } as any;

    mockRequireEventPermission.mockResolvedValue(clonar(dbFiesta));
    mockActualizarFiesta.mockImplementation(async (_id, mutator) => {
      const siguiente = await (mutator as any)(clonar(dbFiesta));
      dbFiesta = clonar(siguiente);
      return { success: true, updatedFiesta: clonar(siguiente) } as any;
    });

    // Tanto A como B abrieron el panel con la misma foto inicial
    const inicialA = clonar((dbFiesta as any).others.entretenimiento);
    const inicialB = clonar((dbFiesta as any).others.entretenimiento);

    // B desactiva el Espejo y guarda primero
    const editadoB = clonar(inicialB);
    editadoB.modules.espejoMagicoFoto.enabled = false;
    const diffB = calcularDiferenciaEntretenimiento(editadoB, inicialB);
    expect(diffB).toEqual({ modules: { espejoMagicoFoto: { enabled: false } } });

    const resB = await saveEntretenimientoFiesta('fiesta-385-ent', diffB);
    expect(resB.success).toBe(true);
    expect(resB.data.modules.espejoMagicoFoto.enabled).toBe(false);

    // Mientras tanto, A (que todavía tenía espejoMagicoFoto.enabled = true en su pantalla) cambia sólo fotocabina.title
    const editadoA = clonar(inicialA);
    editadoA.modules.fotocabina.title = 'Cabina Renovada';
    const diffA = calcularDiferenciaEntretenimiento(editadoA, inicialA);
    expect(diffA).toEqual({ modules: { fotocabina: { title: 'Cabina Renovada' } } });

    const resA = await saveEntretenimientoFiesta('fiesta-385-ent', diffA);
    expect(resA.success).toBe(true);
    // El cambio de A se guardó y el Espejo sigue desactivado como lo dejó B
    expect(resA.data.modules.fotocabina.title).toBe('Cabina Renovada');
    expect(resA.data.modules.espejoMagicoFoto.enabled).toBe(false);
    expect((dbFiesta as any).others.entretenimiento.modules.espejoMagicoFoto.enabled).toBe(false);
  });
});

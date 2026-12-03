/** @jest-environment node */

const copia = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
let store: Record<string, any> = {};
let colaMutacion: Promise<unknown> = Promise.resolve();

jest.mock('server-only', () => ({}));

jest.mock('@/lib/data-service', () => ({
  readData: jest.fn(async (file: string, fallback: any) =>
    file in store ? copia(store[file]) : copia(fallback),
  ),
  writeData: jest.fn(async (file: string, data: any) => {
    store[file] = copia(data);
    return true;
  }),
}));

jest.mock('@/lib/generic-json-store', () => ({
  mutateGenericJsonArray: jest.fn((file: string, cambiar: (lista: any[]) => any[] | null) => {
    const turno = colaMutacion.then(async () => {
      const actual = Array.isArray(store[file]) ? copia(store[file]) : [];
      const siguiente = cambiar(actual);
      if (siguiente !== null) {
        store[file] = copia(siguiente);
      }
      return siguiente;
    });
    colaMutacion = turno.catch(() => null);
    return turno;
  }),
}));

jest.mock('@/lib/social-media/clasificador-comentarios', () => {
  const actual = jest.requireActual('@/lib/social-media/clasificador-comentarios');
  return {
    ...actual,
    clasificarComentario: jest.fn(async () => ({
      classified: true,
      sentiment: 'neutro',
      sentimentReason: 'Consulta de info',
      isInsultOrSpam: false,
      isLegitimateComplaint: false,
      esPregunta: true,
      autoHideRecommended: false,
      debeResponder: true,
    })),
    alertarDuenioPorComentarioNegativo: jest.fn(async () => ({ enviado: true, mensaje: '' })),
  };
});

jest.mock('@/lib/ai/consumo-servidor', () => ({
  hayPresupuestoParaIA: jest.fn(async () => true),
}));

jest.mock('@/ai/cerebro', () => ({
  pedirTexto: jest.fn(async () => ({ ok: true, texto: '¡Hola! Te escribimos.' })),
}));

jest.mock('@/lib/social-media/google-business-resenas', () => ({
  getGoogleBusinessReviews: jest.fn(async () => ({ success: false, reviews: [] })),
  replyToGoogleBusinessReview: jest.fn(async () => ({ success: false })),
  generarBorradorRespuesta: jest.fn(() => 'Borrador'),
}));

import { syncCommentsFromNetworks } from '@/lib/social-media/comments-backfill';

describe('Orden 384 B1 — dos sincronizaciones simultáneas no responden dos veces', () => {
  const originalFetch = global.fetch;
  let privateCalls = 0;
  let publicReplyCalls = 0;
  let failPrivateReply = false;

  beforeEach(() => {
    jest.clearAllMocks();
    privateCalls = 0;
    publicReplyCalls = 0;
    failPrivateReply = false;
    colaMutacion = Promise.resolve();
    process.env.AK_USE_LOCAL_JSON_ONLY = 'false';

    const ahoraIso = new Date().toISOString();
    store = {
      'social-connections.json': [
        {
          platform: 'Facebook',
          isConnected: true,
          pageId: 'fb_page_1',
          pageAccessToken: 'tok_fb_1',
        },
      ],
      'marketing-respuestas-comentarios.json': {
        activo: true,
        comentarios: true,
        palabrasClaveActivo: true,
        palabrasClave: ['INFO'],
        meGusta: false,
      },
      'social-comments.json': [
        {
          id: 'fb_kw_99',
          network: 'Facebook',
          networkCommentId: 'kw_99',
          postId: 'post_1',
          authorName: 'Lucía',
          authorId: 'user_99',
          text: 'Info por favor!!',
          createdAt: ahoraIso,
        },
      ],
    };

    global.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = String(url);
      const method = init?.method || 'GET';

      if (urlStr.includes('/feed')) {
        return { ok: true, status: 200, json: async () => ({ data: [] }) } as Response;
      }
      if (urlStr.includes('/media')) {
        return { ok: true, status: 200, json: async () => ({ data: [] }) } as Response;
      }
      if (urlStr.includes('graph.threads.net')) {
        return { ok: true, status: 200, json: async () => ({ data: [] }) } as Response;
      }
      if (urlStr.includes('/messages') && method === 'POST') {
        privateCalls++;
        await new Promise((r) => setTimeout(r, 25));
        if (failPrivateReply) {
          return { ok: false, status: 500, json: async () => ({}) } as Response;
        }
        return { ok: true, status: 200, json: async () => ({ message_id: 'm_1' }) } as Response;
      }
      if (urlStr.includes('/comments') && method === 'POST') {
        publicReplyCalls++;
        await new Promise((r) => setTimeout(r, 25));
        return { ok: true, status: 200, json: async () => ({ id: 'rep_1' }) } as Response;
      }
      return { ok: true, status: 200, json: async () => ({}) } as Response;
    });
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('con base de mentira que devuelve copias, dos syncCommentsFromNetworks a la vez mandan un solo privado y una sola respuesta pública', async () => {
    await Promise.all([
      syncCommentsFromNetworks({ full: false }),
      syncCommentsFromNetworks({ full: false }),
    ]);

    expect(privateCalls).toBe(1);
    expect(publicReplyCalls).toBe(1);

    const guardado = store['social-comments.json'].find((c: any) => c.id === 'fb_kw_99');
    expect(guardado.privadoEnviadoAt).toBeTruthy();
    expect(guardado.privadoReservadoAt).toBeUndefined();
    expect(guardado.respuestaAutomatica?.texto).toBe('¡Te escribimos por privado! 💬');
    expect(guardado.respuestaReservadaAt).toBeUndefined();
  });

  it('si Meta falla al mandar privado, libera privadoReservadoAt para que pueda reintentarse', async () => {
    failPrivateReply = true;

    await syncCommentsFromNetworks({ full: false });

    expect(privateCalls).toBe(1);
    const guardado = store['social-comments.json'].find((c: any) => c.id === 'fb_kw_99');
    expect(guardado.privadoEnviadoAt).toBeUndefined();
    expect(guardado.privadoReservadoAt).toBeUndefined();
  });
});

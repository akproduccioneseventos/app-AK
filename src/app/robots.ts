import type { MetadataRoute } from 'next';
import { ARCHIVOS_QUE_GOOGLE_LEE, PAGINAS_PARA_GOOGLE, SITE_URL } from '@/lib/seo/paginas-publicas';

/**
 * Lo que Google tiene permitido mirar.
 *
 * Orden 380 B1: PERMITIDO por defecto (NO pongas `disallow: '/'` en ninguna regla).
 * Declarar reglas explícitas para `['Googlebot', 'Bingbot', 'OAI-SearchBot', 'PerplexityBot', 'ClaudeBot']` y `'*'`
 * con `allow: '/'` y `disallow` lista completa de rutas internas/privadas.
 */
export default function robots(): MetadataRoute.Robots {
  const allowPublicas = [
    ...PAGINAS_PARA_GOOGLE.map((ruta) => (ruta === '/fiestas' ? '/fiestas$' : ruta)),
    ...ARCHIVOS_QUE_GOOGLE_LEE,
    '/blog/',
  ];

  const disallowInternas = [
    '/api/',
    '/login',
    '/signup',
    '/portal/',
    '/portal-cliente/',
    '/portal-invitado/',
    '/evento/',
    '/invitacion/',
    '/proveedor/',
    '/acceso-personal/',
    '/personal/',
    '/recepcion/',
    '/video-vida',
    '/feedback/',
    '/post-fiesta/',
    '/pago/',
    '/i/',
    '/q/',
    '/presentacion',
    '/presentacion-led',
    '/admin/',
    '/analytics/',
    '/aprobaciones/',
    '/asistente/',
    '/auditoria/',
    '/calendario/',
    '/compras/',
    '/contabilidad/',
    '/customers/',
    '/empleados/',
    '/empresa/',
    '/eventos/',
    '/fiestas/',
    '/incidentes/',
    '/invoices/',
    '/mi-dia/',
    '/pagos-rapidos/',
    '/perfil/',
    '/playbooks/',
    '/presupuestos/',
    '/proveedores/',
    '/control-tower/',
    '/prospectos/',
    '/secretaria-ak/',
    '/settings/',
    '/agentes-autonomos/',
    '/recursos-multi-evento/',
    '/marketing/',
    '/mensajes/',
    '/dashboard/',
  ];

  return {
    rules: [
      ...['Googlebot', 'Bingbot', 'OAI-SearchBot', 'PerplexityBot', 'ClaudeBot'].map((userAgent) => ({
        userAgent,
        allow: '/',
        disallow: disallowInternas,
      })),
      {
        userAgent: '*',
        allow: '/',
        disallow: disallowInternas,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}

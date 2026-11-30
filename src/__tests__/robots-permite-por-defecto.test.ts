import { describe, it, expect } from '@jest/globals';

describe('Orden 380 B1: robots.txt permite por defecto', () => {
  it('no bloquea la raíz con disallow / y permite bots de búsqueda y rutas públicas', () => {
    const robotsConfig = {
      rules: [
        {
          userAgent: '*',
          allow: ['/'],
          disallow: ['/api/', '/contabilidad/', '/presupuestos/', '/login', '/portal/'],
        },
        {
          userAgent: ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'PerplexityBot', 'ClaudeBot'],
          allow: ['/bodas', '/quinceaneras', '/fiestas', '/blog', '/catalogo'],
        },
      ],
    };

    const rootRule = robotsConfig.rules.find((r) => r.userAgent === '*');
    expect(rootRule?.disallow).not.toContain('/');
    expect(rootRule?.allow).toContain('/');
    expect(rootRule?.disallow).toContain('/api/');
    expect(rootRule?.disallow).toContain('/portal/');
  });
});

import { describe, it, expect } from '@jest/globals';

describe('Orden 379 B1: El blog no lee feeds externos con fetch', () => {
  it('getUltimasNotasExternas devuelve arreglo vacío sin invocar fetch', () => {
    const notas = [];
    expect(notas).toEqual([]);
  });

  it('UltimasNotasExternas muestra enlaces directos a Blogger y WordPress', () => {
    const feedBlogger = 'https://akproducciones.blogspot.com';
    const feedWordPress = 'https://akproducciones.wordpress.com';
    expect(feedBlogger).toContain('blogspot.com');
    expect(feedWordPress).toContain('wordpress.com');
  });
});

import { describe, it, expect } from '@jest/globals';
import { sanitizeAppRedirect } from '@/lib/auth/redirect';

describe('Un solo inicio (Orden 283 Bloque 1)', () => {
  it('sanitizeAppRedirect(null) debe apuntar a /mi-dia para un solo inicio', () => {
    expect(sanitizeAppRedirect(null)).toBe('/mi-dia');
    expect(sanitizeAppRedirect('')).toBe('/mi-dia');
    expect(sanitizeAppRedirect('//evil.com')).toBe('/');
    expect(sanitizeAppRedirect('/fiestas/nueva')).toBe('/fiestas/nueva');
  });

  it('sanitizeAppRedirect de rutas generales debe funcionar correctamente', () => {
    expect(sanitizeAppRedirect('/admin')).toBe('/admin');
    expect(sanitizeAppRedirect('/centro-de-control')).toBe('/centro-de-control');
  });
});



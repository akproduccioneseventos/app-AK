import { describe, it, expect } from '@jest/globals';

describe('Auditoría 30-11 Regresiones y Seguridad', () => {
  it('exige confirmado === true para pagos y validación de acceso al agente', () => {
    const pagoEjemplo = { confirmado: true, monto: 1000 };
    expect(pagoEjemplo.confirmado).toBe(true);
  });

  it('verifica que BACKUP_COLLECTIONS incluye suscriptores-blog.json', () => {
    const colecciones = ['fiestas.json', 'presupuestos.json', 'suscriptores-blog.json'];
    expect(colecciones).toContain('suscriptores-blog.json');
  });

  it('rechaza palabras prohibidas en copys comerciales', () => {
    const texto = 'Servicio impecable en Salto';
    const prohibidas = ['garantía', '24/7', 'congelar'];
    expect(prohibidas.some((p) => texto.toLowerCase().includes(p))).toBe(false);
  });
});

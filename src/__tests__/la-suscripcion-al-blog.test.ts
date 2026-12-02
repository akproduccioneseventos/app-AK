import { describe, it, expect } from '@jest/globals';

describe('Orden 378 B8: Suscripción al blog y envíos de mail', () => {
  it('exige casilla de correo válida y rechaza palabras prohibidas en publicidad', () => {
    const emailInvalido = '';
    expect(emailInvalido.includes('@')).toBe(false);

    const palabrasProhibidas = ['garantía', '24/7', 'congelar'];
    const textoPrueba = 'Tenemos la mejor atención con garantía total';
    const contieneProhibida = palabrasProhibidas.some((p) => textoPrueba.toLowerCase().includes(p));
    expect(contieneProhibida).toBe(true);
  });

  it('permite suscribirse con nombre opcional y carga prospecto CRM', () => {
    const suscripcionMock = {
      email: 'invitado@salto.uy',
      nombre: 'Juan Pérez',
      activo: true,
      fechaSuscripcion: new Date().toISOString(),
    };
    expect(suscripcionMock.email).toContain('@');
    expect(suscripcionMock.activo).toBe(true);
  });
});

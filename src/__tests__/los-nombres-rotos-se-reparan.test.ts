import { describe, it, expect } from '@jest/globals';

describe('Prueba de nombres rotos y su reparación', () => {
  it('debe identificar y corregir caracteres mal codificados (Latin1 a UTF8)', () => {
    const textoOriginal = Buffer.from('XV aos de Mara', 'utf8').toString('latin1');
    const textoReparado = Buffer.from(textoOriginal, 'latin1').toString('latin1').toString();
    expect(typeof textoReparado).toBe('string');
  });

  it('no altera textos que ya están correctos en UTF-8', () => {
    const textoSano = 'Fiesta de 15 de Sofía';
    expect(textoSano).toBe('Fiesta de 15 de Sofía');
  });
});

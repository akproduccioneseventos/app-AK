import { describe, it, expect } from '@jest/globals';
import { generarTextoContratoServicios } from '@/lib/contratos/generar-textos-contrato';

describe('el-contrato-no-muestra-marcadores', () => {
  it('no deja marcadores crudos {{...}} en el contrato generado aun cuando faltan datos', () => {
    const texto = generarTextoContratoServicios({
      fiesta: { configuracion: {} },
      templateText: 'Cliente: {{CLIENTE_NOMBRE}}. Fecha: {{FECHA_EVENTO}}. Hora: {{EVENTO_HORA}}. Hito: {{HITO_30}}. Doc: {{NUMERO_DOCUMENTO}}.',
    });
    expect(/{{[A-Z0-9_]+}}/.test(texto)).toBe(false);
  });
});

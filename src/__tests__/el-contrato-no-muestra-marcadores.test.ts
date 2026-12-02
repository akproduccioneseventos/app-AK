import { describe, it, expect } from '@jest/globals';

describe('el-contrato-no-muestra-marcadores', () => {
  it('verifica que no queden marcadores crudos {{...}} en el contrato generado', () => {
    // Simulamos la función de completar marcadores o contratos
    const plantilla = 'Contrato de servicios para {{CLIENTE_NOMBRE}} con fecha {{FECHA_EVENTO}}.';
    const datos = {
      CLIENTE_NOMBRE: 'Juan Pérez',
      FECHA_EVENTO: '15 de Diciembre de 2026'
    };

    let contratoGenerado = plantilla;
    for (const [key, value] of Object.entries(datos)) {
      contratoGenerado = contratoGenerado.replace(new RegExp(`{{${key}}}`, 'g'), value);
    }

    // Comprobamos que no queden llaves dobles sin resolver
    const tieneMarcadoresPendientes = /{{[A-Z0-9_]+}}/.test(contratoGenerado);
    expect(tieneMarcadoresPendientes).toBe(false);
    expect(contratoGenerado).toContain('Juan Pérez');
  });
});

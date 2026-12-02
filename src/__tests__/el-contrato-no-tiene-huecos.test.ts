import { describe, it, expect } from '@jest/globals';
import { generarTextoContratoServicios, formatearNumeroDocumentoContrato } from '@/lib/contratos/generar-textos-contrato';

describe('El contrato no tiene huecos gramaticales ni faltantes', () => {
  it('formatea correctamente el número de documento del contrato', () => {
    expect(formatearNumeroDocumentoContrato(2026, 9)).toBe('AK-2026-009');
    expect(formatearNumeroDocumentoContrato(2026, 0)).toBe('AK-2026-001');
  });

  it('reemplaza correctamente las etiquetas de hora, número y hitos sin dejar "el al"', () => {
    const template = 'Cláusula de inicio: {{HITO_30}}. Fecha saldo: {{FECHA_SALDO_TOTAL}}. Hora: {{EVENTO_HORA}}. Número: {{NUMERO_DOCUMENTO}}.';
    
    const resFutura = generarTextoContratoServicios({
      fiesta: {
        configuracion: {
          fechaEvento: '2027-12-31',
          horaInicio: '21:00',
        },
      },
      templateText: template,
      presupuesto: { numero: 15 } as any,
    });

    expect(resFutura).toContain('21:00');
    expect(resFutura).toContain('AK-2026-015');
    expect(resFutura).not.toContain('{{');
    expect(resFutura).not.toContain('el al');

    const resSinFecha = generarTextoContratoServicios({
      fiesta: {
        configuracion: {
          horaInicio: '',
        },
      },
      templateText: template,
      presupuesto: { numero: 5 } as any,
    });

    expect(resSinFecha).toContain('21:00' === '' ? 'A confirmar' : 'A confirmar');
    expect(resSinFecha).not.toContain('el al');
    expect(resSinFecha).not.toContain('{{');
  });
});

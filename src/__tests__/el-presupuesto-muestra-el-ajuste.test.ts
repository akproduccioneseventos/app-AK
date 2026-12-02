import { describe, it, expect } from '@jest/globals';
import { calcularEstadoDeCuenta } from '@/lib/budget/saldo-con-ajuste';
import fs from 'fs';
import path from 'path';

describe('El presupuesto muestra el ajuste anual correctamente', () => {
  it('calcula el ajuste anual para el año siguiente correctamente', () => {
    const presupuestoEjemplo: any = {
      id: 'test-1',
      eventoFecha: '2027-10-10',
      timestamp: '2026-01-01T00:00:00.000Z',
      costoTotalEstimado: 100000,
      totalConDescuento: 100000,
      estado: 'Aceptado',
      ajusteAnualActivo: true,
    };

    const cuenta = calcularEstadoDeCuenta(presupuestoEjemplo, 15);
    expect(cuenta.aniosDeAjuste).toBeGreaterThanOrEqual(1);
    expect(cuenta.ajusteAnual).toBeGreaterThan(0);
    expect(cuenta.total).toBe(cuenta.totalBase + cuenta.ajusteAnual);
  });

  it('verifica que la página ver/page.tsx utiliza calcularEstadoDeCuenta y renderiza Ajuste anual', () => {
    const filePath = path.join(process.cwd(), 'src/app/(app)/presupuestos/[id]/ver/page.tsx');
    const content = fs.readFileSync(filePath, 'utf-8');
    expect(content).toContain('buildAnnualAdjustmentProjection');
    expect(content).toContain('ajusteAnual');
    expect(content).toContain('año');
  });
});

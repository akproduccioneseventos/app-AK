import { describe, it, expect } from '@jest/globals';
import {
  mapaParaLaAsistente,
  esPantallaReal,
  MENU_DEL_STAFF,
  CUANTAS_PANTALLAS,
} from '@/lib/multiagent/mapa-app.generado';

describe('Bloque 1 — Asistente de IA: Mapa y Control de Navegación', () => {
  it('el mapa para la asistente contiene las opciones de menú del staff', () => {
    const mapaTexto = mapaParaLaAsistente();
    expect(MENU_DEL_STAFF.length).toBeGreaterThanOrEqual(39);
    expect(mapaTexto).toContain(`MAPA DEL PANEL (${MENU_DEL_STAFF.length} opciones de menu`);
    expect(mapaTexto).toContain('Insumos y Compras → /empresa/insumos');
    expect(mapaTexto).toContain('Facturas → /invoices');
    expect(mapaTexto).toContain('Prospectos → /contabilidad/crm');
    expect(mapaTexto).toContain('Panel Contable → /empresa/contabilidad');
  });

  it('esPantallaReal reconoce correctamente rutas reales de la app', () => {
    expect(esPantallaReal('/empresa/insumos')).toBe(true);
    expect(esPantallaReal('/invoices')).toBe(true);
    expect(esPantallaReal('/contabilidad/crm')).toBe(true);
    // Orden 331: planificador agrupado en 5 pantallas con solapas
    expect(esPantallaReal('/fiestas/nueva/datos')).toBe(true);
    expect(esPantallaReal('/fiestas/nueva/plata-y-papeles')).toBe(true);
    expect(esPantallaReal('/portal-cliente/123')).toBe(true);
    expect(esPantallaReal('/evento/hub/fiesta-456')).toBe(true);
  });

  it('esPantallaReal rechaza rutas inventadas o pantallas inexistentes para evitar navegación rota', () => {
    expect(esPantallaReal('/pantalla-inventada-que-no-existe')).toBe(false);
    expect(esPantallaReal('/admin/pantalla-fantasma')).toBe(false);
    expect(esPantallaReal('/plan-pagos')).toBe(false); // La ruta real es /fiestas/nueva/plan-pagos
    expect(esPantallaReal('/rutas/magicas/ia')).toBe(false);
  });

  it('cada una de las opciones del menú del staff apunta a una pantalla real', () => {
    for (const opcion of MENU_DEL_STAFF) {
      expect(esPantallaReal(opcion.ruta)).toBe(true);
    }
  });

  it('el mapa contiene hasta 180 pantallas indexadas en total (Orden 321)', () => {
    expect(CUANTAS_PANTALLAS).toBeGreaterThan(100);
    // 186: orden 327: página de enlaces de la biografía (/enlaces).
    // 155: orden 331: consolidación de simulador, planificador (28 -> 5) y estaciones (151 pantallas reales).
    // 163: orden 380 bloque 5: 7 páginas de servicio en Salto + página propia /catalogo.
    expect(CUANTAS_PANTALLAS).toBeLessThanOrEqual(163);
  });
});

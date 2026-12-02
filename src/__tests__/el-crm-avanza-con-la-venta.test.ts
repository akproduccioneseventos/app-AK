import { describe, it, expect } from '@jest/globals';
import { avanzarProspectoPorVenta } from '@/lib/crm/avanzar-por-venta';

describe('el-crm-avanza-con-la-venta', () => {
  it('a) Mueve un lead en etapa cotizado a etapa ganadora cuando se acepta un presupuesto', async () => {
    const stages = [
      { id: 'cotizado', name: 'Cotizado', order: 1, isConversionStage: false },
      { id: 'ganado', name: 'Ganado', order: 2, isConversionStage: true },
    ];
    let lead: any = { id: 'lead-1', currentStageId: 'cotizado' };

    const result = await avanzarProspectoPorVenta('lead-1', {
      getStages: async () => stages,
      mutateLead: async (id, fn) => {
        if (lead.id === id) {
          const res = fn(JSON.parse(JSON.stringify(lead)));
          if (res) lead = res;
          return lead;
        }
        return null;
      },
    });

    expect(result.moved).toBe(true);
    expect(result.stageId).toBe('ganado');
    expect(lead.currentStageId).toBe('ganado');
  });

  it('b) Dos llamadas simultáneas (Promise.all) sobre el mismo leadId dejan el lead en la etapa ganadora con una única mutación real', async () => {
    const stages = [
      { id: 'cotizado', name: 'Cotizado', order: 1, isConversionStage: false },
      { id: 'ganado', name: 'Ganado', order: 2, isConversionStage: true },
    ];
    let lead: any = { id: 'lead-1', currentStageId: 'cotizado' };
    let mutationsCount = 0;

    const [res1, res2] = await Promise.all([
      avanzarProspectoPorVenta('lead-1', {
        getStages: async () => stages,
        mutateLead: async (id, fn) => {
          if (lead.id === id) {
            const res = fn(JSON.parse(JSON.stringify(lead)));
            if (!res) return null;
            mutationsCount++;
            lead = res;
            return lead;
          }
          return null;
        },
      }),
      avanzarProspectoPorVenta('lead-1', {
        getStages: async () => stages,
        mutateLead: async (id, fn) => {
          if (lead.id === id) {
            const res = fn(JSON.parse(JSON.stringify(lead)));
            if (!res) return null;
            mutationsCount++;
            lead = res;
            return lead;
          }
          return null;
        },
      }),
    ]);

    expect(lead.currentStageId).toBe('ganado');
    expect(mutationsCount).toBe(1);
    expect(res1.moved !== res2.moved).toBe(true);
  });

  it('c) Si !leadId, retorna { moved: false } sin tocar el store', async () => {
    let touched = false;
    const result = await avanzarProspectoPorVenta('', {
      getStages: async () => [],
      mutateLead: async () => {
        touched = true;
        return null;
      },
    });

    expect(result.moved).toBe(false);
    expect(touched).toBe(false);
  });

  it('d) Si el lead está en etapa perdida, retorna { moved: false } sin moverlo', async () => {
    const stages = [
      { id: 'perdido', name: 'Perdido', order: 1, isLostStage: true },
      { id: 'ganado', name: 'Ganado', order: 2, isConversionStage: true },
    ];
    const lead: any = { id: 'lead-1', currentStageId: 'perdido' };

    const result = await avanzarProspectoPorVenta('lead-1', {
      getStages: async () => stages,
      mutateLead: async (id, fn) => {
        return fn(lead);
      },
    });

    expect(result.moved).toBe(false);
    expect(lead.currentStageId).toBe('perdido');
  });
});

import type { CrmStage, CrmLead } from '@/types/crm';
import { idsDeEtapaGanadora, idsDeEtapaPerdida } from '@/lib/crm/etapas-finales';
import { conTurnoCrm } from '@/lib/crm/turno-crm';

export interface AvanzarPorVentaResult {
  moved: boolean;
  reason?: string;
  stageId?: string;
}

export async function avanzarProspectoPorVenta(
  leadId: string | undefined | null,
  deps: {
    getStages: () => Promise<CrmStage[]>;
    mutateLead: (id: string, fn: (lead: CrmLead) => CrmLead | null) => Promise<CrmLead | null>;
  }
): Promise<AvanzarPorVentaResult> {
  if (!leadId) {
    return { moved: false, reason: 'no_lead' };
  }

  return conTurnoCrm(async () => {
    const stages = await deps.getStages();
    const ganadoras = idsDeEtapaGanadora(stages);
    const perdidas = idsDeEtapaPerdida(stages);

    if (ganadoras.size === 0) {
      return { moved: false, reason: 'no_winning_stage' };
    }

    const targetStageId = [...ganadoras][0];

    const updated = await deps.mutateLead(leadId, (actual) => {
      if (!actual) return null;
      // Normalizar la propiedad de etapa que use el modelo actual (stageId o currentStageId)
      const currentStageId = actual.stageId || (actual as unknown as { currentStageId?: string }).currentStageId;
      
      if (currentStageId && ganadoras.has(currentStageId)) {
        return null; // Ya está en etapa ganadora, idempotente
      }
      if (currentStageId && perdidas.has(currentStageId)) {
        return null; // Nunca mueve un prospecto hacia una etapa perdida
      }

      const updatedAt = new Date().toISOString();
      return {
        ...actual,
        stageId: targetStageId,
        currentStageId: targetStageId,
        updatedAt,
      };
    });

    if (!updated) {
      return { moved: false, reason: 'not_found_or_no_change' };
    }

    return { moved: true, stageId: targetStageId };
  });
}

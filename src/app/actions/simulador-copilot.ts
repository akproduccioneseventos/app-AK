'use server';

import { ai, geminiModel, geminiProModel, getEffectiveGeminiModelForAgent, ejecutarPromptConFallback } from '@/ai/genkit';
import { z } from 'genkit';
import { getArmadoRapidoConfig } from '@/app/actions/armado-rapido';
import { getServiciosEmpresaPublicos } from '@/app/actions/servicios-empresa';
import { getMenusPublicos } from '@/app/actions/menus-catering';
import { checkDateAvailability } from '@/app/actions/simulador-v2';
import * as logger from '@/lib/logger';
import type { ArmadoRapidoConfig } from '@/types/armado-rapido';
import type { ServicioEmpresa } from '@/types/empresa';
import type { FullMenu } from '@/types/catering';
import { readData, writeData } from '@/lib/data-service';
import { CopilotConfig, DEFAULT_COPILOT_CONFIG } from '@/types/copilot';
import { buildPaquetesCatalog, buildSofiaBusinessContext } from '@/lib/ai/sofia-context';
import { requireAppSession, requirePermisoAlguno } from '@/lib/auth/require-session';
import { PERMISOS } from '@/lib/auth/perfiles';
import { detalleDePaquetes } from '@/lib/simulador/detalle-de-paquetes';
import { anotarFalloIA } from '@/lib/ai/consumo-servidor';
import { getBudgetDisplaySettings } from '@/app/actions/settings';
import { seniaDelContrato } from '@/lib/fiesta/senia-valor';
import { hayPresupuestoParaIA, registrarConsumoIA } from '@/lib/ai/consumo-servidor';
import { REGLAS_INMUTABLES_IA } from '@/ai/cerebro';

import { enforcePublicRateLimit } from '@/lib/commercial/public-rate-limit';
const COPILOT_CONFIG_FILE = 'copilot-config.json';

export async function getCopilotConfig(): Promise<CopilotConfig> {
  await requireAppSession();
  return leerCopilotConfig();
}

function aplicarReglasDuenioASofia(texto: string, textoSenia: string): string {
  // no pasa nada si falla: estas líneas BORRAN las frases prohibidas del texto de Sofía.
  return texto
    .replace(/\{\{MONTO_SENA\}\}/g, textoSenia)
    .replace(/congelamos el precio tras la seña del 30%/gi, `se puede reservar la fecha con ${textoSenia}`)
    // no pasa nada si falla: borra la frase prohibida.
    .replace(/se requiere abonar una seña del 30% del costo total estimado del presupuesto/gi, `se abona ${textoSenia}`)
    // no pasa nada si falla: borra la frase prohibida.
    .replace(/seña del 30%/gi, textoSenia)
    // no pasa nada si falla: borra la frase prohibida.
    .replace(/congelamos el precio/gi, 'reservamos la fecha');
}

/** Sin comprobar sesion: son los textos con los que le contesta al prospecto. */
async function leerCopilotConfig(): Promise<CopilotConfig> {
  const [config, budgetSettings] = await Promise.all([
    readData<CopilotConfig>(COPILOT_CONFIG_FILE, DEFAULT_COPILOT_CONFIG),
    getBudgetDisplaySettings().catch(() => null),
  ]);
  const montoSenia = budgetSettings ? seniaDelContrato(undefined, budgetSettings.bookingDepositAmount) : 0;
  const textoSenia = montoSenia > 0
    ? `una seña de $${montoSenia.toLocaleString('es-UY')}`
    : 'una seña';

  const rawPrompt = config?.promptPersonalidad || DEFAULT_COPILOT_CONFIG.promptPersonalidad;
  const rawFaqs = config?.faqs || DEFAULT_COPILOT_CONFIG.faqs;

  return {
    promptPersonalidad: aplicarReglasDuenioASofia(rawPrompt, textoSenia),
    faqs: rawFaqs.map((faq) => ({
      pregunta: aplicarReglasDuenioASofia(faq.pregunta, textoSenia),
      respuesta: aplicarReglasDuenioASofia(faq.respuesta, textoSenia),
    })),
  };
}

export async function saveCopilotConfig(
  newConfig: CopilotConfig
): Promise<{ success: boolean; error?: string }> {
  await requirePermisoAlguno(PERMISOS.ADMINISTRACION);
  try {
    const sanitizedConfig: CopilotConfig = {
      promptPersonalidad: (newConfig.promptPersonalidad || '').trim(),
      faqs: (newConfig.faqs || []).map(faq => ({
        pregunta: (faq.pregunta || '').trim(),
        respuesta: (faq.respuesta || '').trim(),
      })).filter(faq => faq.pregunta && faq.respuesta)
    };
    await writeData(COPILOT_CONFIG_FILE, sanitizedConfig);
    return { success: true };
  } catch (error: any) {
    logger.error('[copilot] Error saving copilot config:', error);
    return { success: false, error: error.message || 'No se pudo guardar la configuración de la IA.' };
  }
}

// Schema for chat history
const ChatHistoryItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
});

// Schema for input state
const SimulatorStateSchema = z.object({
  eventoTipo: z.string().optional(),
  adultos: z.number().optional(),
  ninosYAdolescentes: z.number().optional(),
  eventoFecha: z.string().optional(),
  eventoHoraInicio: z.string().optional(),
  selectedPaqueteId: z.string().optional(),
  selectedServices: z.array(z.string()).optional(),
  selectedEntradas: z.array(z.string()).optional(),
  selectedPrincipal: z.string().optional(),
  selectedInfantil: z.string().optional(),
  incluirClubUruguay: z.boolean().optional(),
  duracionHoras: z.number().optional(),
  currentChatStep: z.string().optional(),
  clienteNombre: z.string().optional(),
  clienteContacto: z.string().optional(),
  paquetesOrServicios: z.string().optional(),
});

const CopilotInputSchema = z.object({
  message: z.string(),
  history: z.array(ChatHistoryItemSchema),
  currentState: SimulatorStateSchema,
});

const GenkitCopilotInputSchema = z.object({
  message: z.string(),
  history: z.array(ChatHistoryItemSchema),
  currentState: SimulatorStateSchema,
  businessContext: z.string(),
  currentStateJson: z.string(),
  copilotSystemPrompt: z.string(),
  faqsJson: z.string(),
});

const CopilotOutputSchema = z.object({
  response: z.string().describe('Texto conversacional de respuesta en español rioplatense (uruguayo: vos, dale, bárbaro).'),
  action: z.object({
    type: z.enum(['none', 'apply_changes', 'check_availability']),
    reason: z.string().optional(),
    changes: z.object({
      eventoTipo: z.string().optional(),
      adultos: z.number().optional(),
      ninosYAdolescentes: z.number().optional(),
      eventoFecha: z.string().optional(),
      eventoHoraInicio: z.string().optional(),
      selectedPaqueteId: z.string().optional(),
      selectedServices: z.array(z.string()).optional(),
      selectedEntradas: z.array(z.string()).optional(),
      selectedPrincipal: z.string().optional(),
      selectedInfantil: z.string().optional(),
      incluirClubUruguay: z.boolean().optional(),
      duracionHoras: z.number().optional(),
      currentChatStep: z.string().optional(),
      clienteNombre: z.string().optional(),
      clienteContacto: z.string().optional(),
      paquetesOrServicios: z.string().optional(),
    }).optional(),
  }).nullish(),
  suggestionPill: z.object({
    label: z.string().describe('Texto del botón (máximo 4 palabras, ej: "Cambiar a Oro y Ahorrar")'),
    messageToSubmit: z.string().describe('Mensaje de texto a enviar al chat cuando se pulse el botón'),
  }).optional(),
});

export type CopilotInput = z.infer<typeof CopilotInputSchema>;
export type CopilotOutput = z.infer<typeof CopilotOutputSchema>;

function normalizeCopilotInput(input: CopilotInput): CopilotInput | null {
  const parsed = CopilotInputSchema.safeParse(input);
  if (!parsed.success) return null;

  return {
    ...parsed.data,
    message: parsed.data.message.trim().slice(0, 1000),
    history: parsed.data.history.slice(-12).map((item) => ({
      ...item,
      content: item.content.slice(0, 600),
    })),
    currentState: {
      ...parsed.data.currentState,
      selectedServices: parsed.data.currentState.selectedServices?.slice(0, 100),
      selectedEntradas: parsed.data.currentState.selectedEntradas?.slice(0, 10),
    },
  };
}

function sanitizeCopilotOutput(
  output: CopilotOutput,
  config: ArmadoRapidoConfig | null,
  services: ServicioEmpresa[],
  menus: FullMenu[],
): CopilotOutput {
  if (!output.action?.changes) return output;

  const packageIds = new Set((config?.paquetes || []).map((item) => item.id));
  const serviceIds = new Set(services.map((item) => item.id));
  const dishIds = new Set(menus.flatMap((menu) => menu.items || []).map((item) => item.id));
  const allowedSelectionIds = new Set([...serviceIds, ...dishIds]);
  const changes = { ...output.action.changes };

  if (changes.selectedPaqueteId && !packageIds.has(changes.selectedPaqueteId)) delete changes.selectedPaqueteId;
  if (changes.selectedServices) {
    changes.selectedServices = [...new Set(changes.selectedServices.filter((id) => serviceIds.has(id)))].slice(0, 100);
  }
  if (changes.selectedEntradas) {
    changes.selectedEntradas = [...new Set(changes.selectedEntradas.filter((id) => dishIds.has(id)))].slice(0, 2);
  }
  if (changes.selectedPrincipal && !allowedSelectionIds.has(changes.selectedPrincipal)) delete changes.selectedPrincipal;
  if (changes.selectedInfantil && !allowedSelectionIds.has(changes.selectedInfantil)) delete changes.selectedInfantil;
  if (changes.adultos !== undefined) changes.adultos = Math.min(1000, Math.max(1, Math.round(changes.adultos)));
  if (changes.ninosYAdolescentes !== undefined) {
    changes.ninosYAdolescentes = Math.min(500, Math.max(0, Math.round(changes.ninosYAdolescentes)));
  }
  if (changes.duracionHoras !== undefined) changes.duracionHoras = changes.duracionHoras > 4 ? 5 : 3;
  if (changes.eventoFecha && !/^\d{4}-\d{2}-\d{2}$/.test(changes.eventoFecha)) delete changes.eventoFecha;

  return {
    ...output,
    action: {
      ...output.action,
      type: Object.keys(changes).length > 0 ? output.action.type : 'none',
      changes: Object.keys(changes).length > 0 ? changes : undefined,
    },
  };
}

const SYSTEM_PROMPT = `{{{copilotSystemPrompt}}}

## BASE DE CONOCIMIENTO Y FAQs (PREGUNTAS FRECUENTES):
Utilizá las siguientes FAQs para responder cualquier duda del usuario:
{{{faqsJson}}}`;

// Define prompt with Genkit
const copilotPrompt = ai.definePrompt({
  name: 'copilotPrompt',
  model: geminiProModel,
  input: { schema: GenkitCopilotInputSchema },
  output: { schema: CopilotOutputSchema },
  system: SYSTEM_PROMPT,
  prompt: `## INFORMACIÓN DE LA EMPRESA (PAQUETES Y SERVICIOS DISPONIBLES):
{{{businessContext}}}

## ESTADO ACTUAL DEL SIMULADOR DEL CLIENTE:
{{{currentStateJson}}}

## HISTORIAL DE CHARLA:
{{#each history}}
{{role}}: {{content}}
{{/each}}

## MENSAJE DEL USUARIO A RESPONDER:
{{{message}}}`,
});

/**
 * Main server action to talk to the AI Copilot.
 */
export async function chatWithBudgetCopilot(
  input: CopilotInput
): Promise<CopilotOutput> {
  const normalizedInput = normalizeCopilotInput(input);
  if (!normalizedInput?.message) {
    return {
      response: 'Contame brevemente qué tipo de fiesta querés organizar y te ayudo a armarla.',
      action: { type: 'none' },
    };
  }

  /**
   * Freno contra robots. Este chat le pregunta a la inteligencia artificial y eso
   * se paga por pedido: sin tope, un programa automatico deja la cuenta vacia en
   * una noche.
   *
   * **La cuenta NO puede ir por un dato que escribe el visitante.** La primera
   * version contaba por el nombre o el contacto del prospecto: cambiando el
   * nombre en cada pedido, el freno no frenaba nada. Se cuenta por la direccion
   * de quien llama, que el visitante no elige, mas un techo compartido para toda
   * la pantalla.
   */
  try {
    await enforcePublicRateLimit({
      scope: 'simulador-copilot',
      limit: 30,
      windowMs: 15 * 60_000,
    });
    await enforcePublicRateLimit({
      scope: 'simulador-copilot-techo',
      limit: 400,
      windowMs: 15 * 60_000,
      ignoreClientAddress: true,
    });
  } catch {
    return {
      response: 'Estas yendo muy rapido. Espera un momentito y segui la charla, o escribinos por WhatsApp y te atendemos al toque.',
      action: { type: 'none' },
    };
  }

  const [config, services, menus, copilotConfig] = await Promise.all([
    getArmadoRapidoConfig().catch(() => null),
    getServiciosEmpresaPublicos().catch(() => []),
    getMenusPublicos().catch(() => []),
    leerCopilotConfig().catch(() => DEFAULT_COPILOT_CONFIG),
  ]);
  const apiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;

  // FALLBACK: Rule-based static response if API Key is not configured
  if (!apiKey) {
    logger.warn('[copilot] API Key missing. Falling back to rule-based engine.');
    // no pasa nada si falla: anotar el fallo es accesorio; la respuesta de respaldo sale igual (pregunta 133).
    await anotarFalloIA('simulador-copilot', 'API Key missing').catch(() => {});
    return sanitizeCopilotOutput(getStaticFallbackResponse(normalizedInput, config), config, services, menus);
  }

  try {
    const paquetesCatalog = buildPaquetesCatalog(config, services);
    const businessContext = buildSofiaBusinessContext(config, services, menus);

    const currentStateJson = JSON.stringify(normalizedInput.currentState);

    // Lo que se paga pasa por el contador, siempre. Sin esto el gasto de este chat
    // no aparecia en ningun lado y el tope mensual no lo frenaba. Si no hay
    // presupuesto, contesta igual con las respuestas escritas a mano.
    const { hayPresupuestoParaIA, registrarConsumoIA } = await import('@/lib/ai/consumo-servidor');
    if (!(await hayPresupuestoParaIA())) {
      return sanitizeCopilotOutput(getStaticFallbackResponse(normalizedInput, config), config, services, menus);
    }

    const preguntaPorPaquetes = /paquete|incluye|trae|diferencia/i.test(normalizedInput.message);
    const detalleTexto = detalleDePaquetes(paquetesCatalog);
    const promptPersonalidad = preguntaPorPaquetes
      ? `${copilotConfig.promptPersonalidad}\n\nIMPORTANTE: No enumeres qué incluye cada paquete: el detalle va aparte.`
      : copilotConfig.promptPersonalidad;

    // 2. Call Gemini
    const effectiveModel = await getEffectiveGeminiModelForAgent('comercial', { deep: true });
    // no pasa nada si falla: el tope ya se miró arriba (hayPresupuestoParaIA) y el consumo se anota con registrarConsumoIA.
    const { output } = await ejecutarPromptConFallback(copilotPrompt, {
      message: normalizedInput.message,
      history: normalizedInput.history,
      currentState: normalizedInput.currentState,
      businessContext,
      currentStateJson,
      copilotSystemPrompt: promptPersonalidad,
      faqsJson: JSON.stringify(copilotConfig.faqs)
    } as any, effectiveModel);

    await registrarConsumoIA('copiloto-presupuesto');

    if (!output) {
      throw new Error('Gemini no retornó una respuesta válida.');
    }

    if (preguntaPorPaquetes && detalleTexto && !output.response.includes(detalleTexto)) {
      output.response = `${output.response.trim()}\n\n${detalleTexto}`;
    }

    // 3. Process check_availability custom tool logic on server side
    if (output.action?.type === 'check_availability') {
      const fecha = output.action.changes?.eventoFecha || '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        output.response = 'Para saber si hay lugar, lo confirmamos con la fecha exacta. Decime qué día tenés en mente y lo revisamos.';
        output.action.type = 'none';
        output.action.changes = undefined;
      } else {
        try {
          const dateCheck = await checkDateAvailability(fecha);
        if (!dateCheck.isOccupied) {
          output.response = `¡Buenas noticias! Estuve revisando el calendario y la fecha del ${fecha} está libre para tu evento. ¿Querés que la guardemos en el simulador?`;
          output.suggestionPill = {
            label: 'Guardar esta fecha',
            messageToSubmit: `Sí, guardar fecha ${fecha}`
          };
          output.action.type = 'apply_changes';
        } else {
          output.response = `Estuve chequeando y la fecha del ${fecha} ya está ocupada o reservada. ¿Querés probar con otra fecha cercana?`;
          output.action.type = 'none';
          output.action.changes = undefined;
        }
      } catch {
        // No se pudo leer el calendario: no se dice ni "libre" ni "ocupada".
        output.response = `No pude revisar el calendario ahora. Podés seguir armando tu presupuesto y AK te confirma la fecha del ${output.action.changes?.eventoFecha} antes de la reserva.`;
        output.action.type = 'none';
        output.action.changes = undefined;
      }
      }
    }

    return sanitizeCopilotOutput({
      response: output.response,
      action: output.action ? {
        type: output.action.type as 'none' | 'apply_changes' | 'check_availability',
        reason: output.action.reason || undefined,
        changes: output.action.changes || undefined
      } : { type: 'none' as const },
      suggestionPill: output.suggestionPill || undefined
    }, config, services, menus);

  } catch (error: any) {
    logger.error('[copilot] Error in chatWithBudgetCopilot:', error);
    // no pasa nada si falla: anotar el fallo es accesorio; la respuesta de respaldo sale igual (pregunta 133).
    await anotarFalloIA('simulador-copilot', error?.message || String(error)).catch(() => {});
    const fallback = getStaticFallbackResponse(normalizedInput, config);
    if (/paquete|incluye|trae|diferencia/i.test(normalizedInput.message)) {
      const serviceById = new Map((services || []).map((service) => [service.id, service]));
      const paquetesCatalogFallback = (config?.paquetes || []).map((pkg) => ({
        id: pkg.id,
        nombre: pkg.nombre,
        serviciosIncluidos: pkg.serviciosIncluidos.map((inc) => ({
          id: inc.id,
          nombre: serviceById.get(inc.id)?.nombre || 'Servicio',
          esRegalo: Boolean(inc.esRegalo),
        })),
      }));
      const detalle = detalleDePaquetes(paquetesCatalogFallback);
      if (detalle && !fallback.response.includes(detalle)) {
        fallback.response = `${fallback.response.trim()}\n\n${detalle}`;
      }
    }
    return sanitizeCopilotOutput(fallback, config, services, menus);
  }
}

/**
 * Deterministic rule-based fallback response if Gemini fails.
 */
function getStaticFallbackResponse(input: CopilotInput, config: ArmadoRapidoConfig | null): CopilotOutput {
  const msg = input.message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Fallback 1: Date check request
  const dateRegex = /(\d{4})[-/](\d{2})[-/](\d{2})/;
  const dateMatch = msg.match(dateRegex);
  if (dateMatch) {
    const matchedDate = dateMatch[0];
    return {
      response: `Dale, para ver si el ${matchedDate} está disponible te sugiero usar el calendario interactivo a la izquierda. Ahí podés elegir el día y ver en tiempo real si el salón está libre.`,
      action: { type: 'none' as const }
    };
  }

  // Fallback 2: Reduce budget request
  if (msg.includes('barato') || msg.includes('bajar') || msg.includes('precio') || msg.includes('ahorrar') || msg.includes('reducir')) {
    const lowerPackage = (config?.paquetes || []).find((item) => {
      const normalized = `${item.id} ${item.nombre}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return normalized.includes('plata') || normalized.includes('bronce') || normalized.includes('basico');
    }) || config?.paquetes?.[0];

    return {
      response: lowerPackage
        ? `¡Dale, te ayudo a ahorrar! Podemos probar el paquete ${lowerPackage.nombre} y revisar los servicios adicionales.`
        : '¡Dale, te ayudo a ahorrar! Revisemos los servicios adicionales y dejemos solamente lo esencial para tu fiesta.',
      action: lowerPackage
        ? { type: 'apply_changes' as const, changes: { selectedPaqueteId: lowerPackage.id } }
        : { type: 'none' as const },
      suggestionPill: lowerPackage ? {
        label: `Probar ${lowerPackage.nombre}`.slice(0, 40),
        messageToSubmit: `Probar paquete ${lowerPackage.nombre}`,
      } : undefined,
    };
  }

  // Fallback 3: Package information request
  if (msg.includes('paquete') || msg.includes('premium') || msg.includes('platino') || msg.includes('oro') || msg.includes('plata') || msg.includes('bronce') || msg.includes('basico')) {
    const foundPkg = (config?.paquetes || []).find((pkg) => {
      const normalizedName = pkg.nombre
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      const normalizedId = pkg.id
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return msg.includes(normalizedName) || msg.includes(normalizedId);
    });

    const recommendedPackage = foundPkg
      || (config?.paquetes || []).find((pkg) => pkg.id === input.currentState.selectedPaqueteId)
      || (config?.paquetes || []).find((pkg) => pkg.recommended)
      || config?.paquetes?.[0];
    const includedCount = recommendedPackage?.serviciosIncluidos.length || 0;
    return {
      response: recommendedPackage
        ? `Para tu configuración te conviene revisar ${recommendedPackage.nombre}. Tiene ${includedCount} servicios configurados y ahora podés ver cada inclusión y el total estimado directamente en su tarjeta.`
        : 'Todavía no hay paquetes configurados para este tipo de evento. Podés armar una propuesta a medida con los servicios disponibles.',
      action: recommendedPackage
        ? { type: 'apply_changes' as const, changes: { selectedPaqueteId: recommendedPackage.id } }
        : { type: 'none' as const },
    };
  }

  // Generic conversational fallback
  return {
    response: `¡Hola! Soy Sofía. En este momento estoy funcionando en modo asistente básico, pero podés ajustar invitados, menús o paquetes directamente a la izquierda y el presupuesto se calculará al instante. ¡Armá tu fiesta ahí!`,
    action: { type: 'none' as const }
  };
}


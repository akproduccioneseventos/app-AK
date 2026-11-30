import 'server-only';

import { pedirTexto } from '@/ai/cerebro';
import type { AkAgentType, AkMultiAgentInput, AkMultiAgentOutput } from '@/types/multiagent';
import { runMultiAgent } from '@/ai/flows/multiagent-flow';
import { getPresupuestos, savePresupuesto } from '@/app/actions/presupuestos';
import { getCrmLeads, addCrmLead } from '@/app/actions/crm';
import { getFiestaById, getFiestas } from '@/app/actions/fiesta/fiesta.actions';
import {
  prepareAssistantBudgetProposal,
  confirmAndSaveAssistantBudget,
  prepareWhatsAppMessage,
} from '@/lib/multiagent/assistant-crm-actions';
import {
  crearTareaDesdeMultiagente,
  crearRecordatorioDesdeMultiagente,
} from '@/app/actions/multiagent';
import { hayPresupuestoParaIA, registrarConsumoIA } from '@/lib/ai/consumo-servidor';
import { clavePresupuestoChat } from '@/lib/multiagent/intento-presupuesto';
import { validarAccesoAlAgente } from '@/lib/multiagent/validar-acceso-agente';
import { verifySession } from '@/lib/auth/session-token';

/**
 * Elige el presupuesto que pidió el asistente. Con número, sólo por número (y si el nombre no coincide, frena); con
 * nombre, una sola coincidencia o pregunta. Antes un nombre vacío coincidía con todos y se devolvía el primero de la
 * lista: el presupuesto de otro cliente (auditoría externa 21/11/2026, IA-01).
 */
export function elegirPresupuestoPedido<T extends { id: string; clienteNombre?: string; estado?: string }>(
  presupuestos: T[],
  args: { id?: unknown; nombreCliente?: unknown },
): { ok: true; presupuesto: T | undefined } | { ok: false; motivo: string; candidatos?: Array<{ id: string; clienteNombre?: string; estado?: string }> } {
  const id = typeof args.id === 'string' ? args.id.trim() : '';
  const nombre = typeof args.nombreCliente === 'string' ? args.nombreCliente.trim().toLowerCase() : '';
  if (id) {
    const p = presupuestos.find((item) => item.id === id);
    if (p && nombre && !(p.clienteNombre || '').toLowerCase().includes(nombre)) {
      return { ok: false, motivo: 'El número y el nombre del cliente no coinciden: confirmá cuál es.' };
    }
    return { ok: true, presupuesto: p };
  }
  if (!nombre) return { ok: true, presupuesto: undefined };
  const candidatos = presupuestos.filter((item) => (item.clienteNombre || '').toLowerCase().includes(nombre));
  if (candidatos.length > 1) {
    return {
      ok: false,
      motivo: `Hay ${candidatos.length} presupuestos con ese nombre: preguntá cuál es.`,
      candidatos: candidatos.slice(0, 5).map((c) => ({ id: c.id, clienteNombre: c.clienteNombre, estado: c.estado })),
    };
  }
  return { ok: true, presupuesto: candidatos[0] };
}

export const MAX_ESPECIALISTAS_POR_PEDIDO = 3;
export const MAX_VUELTAS_POR_PEDIDO = 5;

export interface EspecialistaProgreso {
  id: AkAgentType;
  nombre: string;
  estado: 'consultando' | 'listo' | 'error';
  resumen?: string;
}

export interface EncargadoExecutionResult extends AkMultiAgentOutput {
  especialistasConsultados: EspecialistaProgreso[];
  vueltasRealizadas: number;
  preguntasAlDueno?: string[];
  presupuestoRestanteAviso?: string;
  pasosEjecutados?: string[];
}

/**
 * Detecta qué especialistas son necesarios para resolver la consulta.
 * Limita estrictamente a un máximo de 3 especialistas.
 */
export function seleccionarEspecialistas(mensaje: string, pathname?: string, fiestaId?: string): AkAgentType[] {
  const msg = mensaje.toLowerCase();
  const especialistas: Set<AkAgentType> = new Set();

  const esFinanciero = /(pago|cuota|saldo|factura|rentabilidad|ganancia|costo|ingreso|seña|sena|deuda|cobro|plata|cuanto sale)/i.test(msg);
  const esFiesta = /(fiesta|evento|cumple|boda|xv|quince|mozo|salon|salón|catering|menu|menú|invitados|decoracion|decoración|dj)/i.test(msg) || Boolean(fiestaId);
  const esComercial = /(lead|prospecto|presupuesto|cliente|vender|venta|cotiz|cerrar)/i.test(msg);
  const esMarketing = /(redes|instagram|facebook|tiktok|anuncio|publicar|post|historia|reel|publicidad)/i.test(msg);
  const esSecretaria = /(agenda|reunion|reunión|cita|recordatorio|llamar|llamada|horario)/i.test(msg);

  if (esFiesta) especialistas.add('fiesta');
  if (esFinanciero) especialistas.add('contable');
  if (esComercial) especialistas.add('comercial');
  if (esMarketing) especialistas.add('marketing');
  if (esSecretaria) especialistas.add('secretaria');

  if (especialistas.size === 0) {
    especialistas.add('central');
  }

  // Tope estricto de máximo 3 especialistas
  return Array.from(especialistas).slice(0, MAX_ESPECIALISTAS_POR_PEDIDO);
}

/**
 * Herramientas de ejecución para el Encargado.
 * Tras cada acción que modifica datos, lee de vuelta la base para comprobar el resultado real.
 */
async function ejecutarHerramienta(
  nombre: string,
  args: Record<string, any>,
  contexto: { fiestaId?: string; pathname?: string; requestId?: string; presupuestoOrdinal?: number }
): Promise<{ exito: boolean; resultado: any; comprobacion?: string; error?: string }> {
  try {
    switch (nombre) {
      case 'buscar_persona_o_prospecto': {
        const query = (args.query || '').toLowerCase().trim();
        const leads = await getCrmLeads();
        const encontrados = leads.filter(
          (l) => l.name.toLowerCase().includes(query) || (l.phone && l.phone.includes(query))
        );
        return {
          exito: true,
          resultado: encontrados.length > 0 ? encontrados.slice(0, 3) : null,
          comprobacion: encontrados.length > 0
            ? `Se encontraron ${encontrados.length} coincidencia(s), mostrando hasta 3:\n${encontrados.slice(0, 3).map(l => `- ${l.name}${l.phone ? ` (${l.phone})` : ''}`).join('\n')}`
            : 'No se encontraron personas con ese nombre.',
        };
      }

      case 'crear_prospecto': {
        const res = await addCrmLead({
          name: args.nombre,
          phone: args.telefono,
          partyType: args.tipoEvento || 'Fiesta',
          followUpDate: args.fechaEvento,
          guestCount: args.invitados ? Number(args.invitados) : undefined,
          notes: args.notas || 'Creado por el Encargado',
          acquisition: { source: 'direct', campaign: 'encargado_agent' },
        });
        if (!res.success) return { exito: false, resultado: null, error: res.error || 'El prospecto no quedo confirmado.' };
        // Comprobación leyendo la base de nuevo
        const leadsActualizados = await getCrmLeads().catch(() => []);
        const guardado = leadsActualizados.find((l) => l.id === res.lead?.id || l.name === args.nombre);
        return {
          exito: res.success,
          resultado: res.lead,
          comprobacion: guardado ? `Confirmado: prospecto guardado correctamente en base con ID ${guardado.id}.` : 'Aviso: no se pudo verificar en base de datos.',
        };
      }

      case 'armar_presupuesto': {
        const operationId = clavePresupuestoChat(contexto.requestId, contexto.presupuestoOrdinal || 1);
        const prop = await prepareAssistantBudgetProposal({
          clientName: args.nombreCliente,
          phone: args.telefono,
          partyType: args.tipoEvento || 'Fiesta',
          eventDate: args.fechaEvento,
          guestCount: args.invitados != null ? Number(args.invitados) : undefined,
          adultCount: args.adultos != null ? Number(args.adultos) : undefined,
          adolescentCount: args.adolescentes != null ? Number(args.adolescentes) : undefined,
          childCount: args.ninos != null ? Number(args.ninos) : undefined,
          venueName: args.salon,
          requestedServices: args.servicios || [],
          notes: args.notas,
        });

        if (prop.serviciosNoEncontrados.length) {
          return { exito: false, resultado: null, error: `No guarde un presupuesto incompleto. Aclara estos servicios: ${prop.serviciosNoEncontrados.join(', ')}.` };
        }
        if (!prop.presupuesto.itemsPresupuestados?.length) {
          return { exito: false, resultado: null, error: 'No encontre servicios del catalogo para calcular ese presupuesto. Indica que servicios queres incluir.' };
        }

        const guardado = await confirmAndSaveAssistantBudget(prop.presupuesto as any, operationId);
        if (!guardado.success) return { exito: false, resultado: null, error: guardado.error || 'El presupuesto no quedo confirmado.' };
        // Comprobación leyendo presupuestos reales
        const presupuestos = await getPresupuestos().catch(() => []);
        const verificado = presupuestos.find((p) => p.id === guardado.presupuestoId);

        return {
          exito: guardado.success,
          resultado: { id: guardado.presupuestoId, total: prop.totalCalculado, desglose: prop.desglose },
          comprobacion: verificado ? `Confirmado: presupuesto guardado por $${Number(verificado.costoTotalEstimado).toLocaleString('es-UY')} con estado ${verificado.estado}.` : 'No se pudo verificar el guardado en la base.',
        };
      }

      case 'leer_presupuesto': {
        const presupuestos = await getPresupuestos();
        // Con un número, se busca SÓLO por número. Antes un nombre vacío coincidía con todos y devolvía el primero de la
        // lista: se respondía con el presupuesto (importe y estado) de otro cliente (auditoría externa 21/11/2026, IA-01).
        const eleccion = elegirPresupuestoPedido(presupuestos, args);
        if (!eleccion.ok) return { exito: false, resultado: eleccion.candidatos ?? null, comprobacion: eleccion.motivo };
        const p = eleccion.presupuesto;
        if (!p) {
          return { exito: false, resultado: null, comprobacion: 'Presupuesto no encontrado.' };
        }
        const [{ verifySession }, { puede, PERMISOS }] = await Promise.all([
          import('@/lib/auth/session-token'),
          import('@/lib/auth/perfiles'),
        ]);
        const auth = await verifySession().catch(() => ({ success: false as const, user: undefined }));
        const puedeVerPlata = Boolean(auth.success && auth.user && puede(auth.user, PERMISOS.CONTABILIDAD));
        if (!puedeVerPlata) {
          const sinMontos = {
            id: p.id,
            numero: p.numero,
            clienteNombre: p.clienteNombre,
            eventoTipo: p.eventoTipo,
            eventoFecha: p.eventoFecha,
            salonFiestas: p.salonFiestas,
            estado: p.estado,
            itemsPresupuestados: (p.itemsPresupuestados || []).map((i) => ({
              nombreServicio: i.nombreServicio,
              cantidad: i.cantidad,
              categoriaServicio: i.categoriaServicio,
            })),
          };
          return {
            exito: true,
            resultado: sinMontos,
            comprobacion: `Presupuesto encontrado: #${p.numero || p.id}, Estado ${p.estado} (los montos y totales son exclusivos de Contabilidad).`,
          };
        }
        return {
          exito: true,
          resultado: p,
          comprobacion: `Presupuesto encontrado: Total $${Number(p.costoTotalEstimado || 0).toLocaleString('es-UY')}, Estado ${p.estado}.`,
        };
      }

      case 'buscar_fiestas': {
        const query = (args.query || '').toLowerCase().trim();
        const fiestas = await getFiestas(false);
        const filtradas = fiestas.filter(
          (f) =>
            (f.configuracion?.nombreEvento || '').toLowerCase().includes(query) ||
            (f.configuracion?.clienteNombre || '').toLowerCase().includes(query)
        );
        return {
          exito: true,
          resultado: filtradas.slice(0, 3).map((f) => ({
            id: f.id,
            nombre: f.configuracion?.nombreEvento,
            fecha: f.configuracion?.fechaEvento,
            invitados: f.configuracion?.invitadosEstimados,
          })),
          comprobacion: `Se encontraron ${filtradas.length} fiesta(s), mostrando hasta 3:\n${filtradas.slice(0, 3).map(f => `- ${f.configuracion?.nombreEvento || f.id}${f.configuracion?.fechaEvento ? `: ${f.configuracion.fechaEvento}` : ''}`).join('\n')}`,
        };
      }

      case 'crear_tarea': {
        const fiestaId = args.fiestaId || contexto.fiestaId;
        if (!fiestaId) {
          // Sin fiesta no hay dónde colgar la tarea: queda como recordatorio general, y se dice.
          const pendiente = [args.texto, args.fechaLimite ? `para el ${args.fechaLimite}` : ''].filter(Boolean).join(' · ');
          const rec = await crearRecordatorioDesdeMultiagente({
            titulo: 'Pendiente: ' + String(args.texto || 'tarea').slice(0, 60),
            mensaje: pendiente || 'Pendiente sin detalle',
            tipo: 'aviso',
          });
          return {
            exito: rec.success,
            resultado: rec.success ? { recordatorioGeneral: pendiente } : null,
            comprobacion: rec.success
              ? 'No había una fiesta: la tarea quedó como recordatorio general (no como tarea de una fiesta).'
              : 'Error al guardar el recordatorio general.',
            error: rec.success ? undefined : (rec as { error?: string }).error,
          };
        }
        const res = await crearTareaDesdeMultiagente({
          fiestaId,
          texto: args.texto,
          asignadaA: args.asignadaA || 'Organizador',
          fechaLimite: args.fechaLimite,
        });
        return {
          exito: res.success,
          resultado: res.tarea,
          comprobacion: res.success ? `Tarea "${args.texto}" creada y confirmada en la fiesta.` : 'Error al guardar tarea.',
        };
      }

      case 'crear_recordatorio': {
        const res = await crearRecordatorioDesdeMultiagente({
          titulo: args.titulo || 'Aviso del Encargado',
          mensaje: args.mensaje,
          tipo: args.tipo || 'aviso',
          fiestaId: contexto.fiestaId,
        });
        return {
          exito: res.success,
          resultado: res.notification,
          comprobacion: res.success ? 'Recordatorio agendado correctamente.' : 'Error al agendar recordatorio.',
        };
      }

      case 'preparar_whatsapp': {
        const wa = prepareWhatsAppMessage({
          recipientName: args.destinatario,
          purpose: args.motivo || 'general',
          eventName: args.nombreEvento,
          amountDue: args.monto,
          customDetails: args.detalles,
        });
        return {
          exito: true,
          resultado: wa,
          comprobacion: `Texto de WhatsApp preparado; no se envio ni se guardo en una bandeja.\n${wa.message}`,
        };
      }

      default:
        return { exito: false, resultado: null, error: `Herramienta desconocida: ${nombre}` };
    }
  } catch (err: any) {
    return { exito: false, resultado: null, error: err?.message || 'Error ejecutando herramienta.' };
  }
}

/**
 * El Encargado coordina a su equipo y ejecuta en bucle de hasta 5 vueltas agénticas,
 * comprobando cada paso en la base y haciendo una sola pregunta si falta un dato clave.
 */
export async function ejecutarEncargado(input: AkMultiAgentInput): Promise<EncargadoExecutionResult> {
  const hayPresupuesto = await hayPresupuestoParaIA().catch(() => false);
  if (!hayPresupuesto) {
    return {
      success: true,
      response: 'Che, este mes ya usé todo lo que tengo asignado de inteligencia artificial; sigo contestando lo que pueda con los datos guardados en la app sin consultar al modelo.',
      agentType: 'central',
      agentName: 'Encargado General AK',
      especialistasConsultados: [],
      vueltasRealizadas: 0,
      presupuestoRestanteAviso: 'Tope mensual alcanzado.',
    };
  }

  // Si el mensaje es una consulta simple o informativa general, usamos la coordinación rápida
  const esPedidoAccion = /(arm[aá]|cre[aá]|gener[aá]|prepar[aá]|agend[aá]|busc[aá]|hac[eé]|pon[eé]|guard[aá]|anot[aá])/i.test(input.message);

  if (!esPedidoAccion) {
    const especialistasRaw = seleccionarEspecialistas(input.message, input.pathname, input.fiestaId);
    const sessionAuth = await verifySession().catch(() => ({ success: false as const, user: undefined }));
    const userObj = sessionAuth.success ? sessionAuth.user : undefined;
    const especialistas = especialistasRaw.filter(esp => {
      if (esp === 'central') return true;
      if (!userObj) return false;
      const val = validarAccesoAlAgente(userObj, esp);
      return val.ok;
    });

    const progreso: EspecialistaProgreso[] = [];
    const hallazgos: string[] = [];
    let algunoEnRespaldo = false;

    if (especialistas.length === 1 && especialistas[0] !== 'central') {
      const singleResult = await runMultiAgent({ ...input, agentType: especialistas[0] });
      return {
        ...singleResult,
        especialistasConsultados: [{ id: especialistas[0], nombre: singleResult.agentName, estado: singleResult.success ? 'listo' : 'error', resumen: singleResult.response?.slice(0, 100) }],
        vueltasRealizadas: 1,
      };
    }

    for (const esp of especialistas) {
      const nombreEsp = esp === 'contable' ? 'Contabilidad' : esp === 'fiesta' ? 'Coordinación de Fiestas' : esp === 'comercial' ? 'Ventas' : esp === 'marketing' ? 'Marketing' : esp === 'secretaria' ? 'Secretaría' : 'General';
      progreso.push({ id: esp, nombre: nombreEsp, estado: 'consultando' });
      try {
        const resEsp = await runMultiAgent({ ...input, agentType: esp });
        const progItem = progreso.find((p) => p.id === esp);
        if (progItem) {
          progItem.estado = resEsp.success ? 'listo' : 'error';
          progItem.resumen = resEsp.response;
        }
        if (resEsp.modoRespaldo) algunoEnRespaldo = true;
        if (resEsp.success && resEsp.response) hallazgos.push(`[${nombreEsp}]: ${resEsp.response}`);
      } catch {
        const progItem = progreso.find((p) => p.id === esp);
        if (progItem) progItem.estado = 'error';
        hallazgos.push(`[${nombreEsp}]: no pude obtener datos en este momento.`);
      }
    }

    // (Consumo ya registrado por pedirTexto)

    const promptSintesis = `Sos el Encargado General de AK Producciones Eventos.
El dueño te preguntó: "${input.message}".
Tus especialistas trajeron esto:
${hallazgos.join('\n\n')}

Instrucciones:
1. Hablá en primera persona, en español rioplatense natural (vos, bo, che, dale).
2. NUNCA digas "el agente contable informa" ni "el especialista de marketing dice".
3. Unificá todo en una sola respuesta clara y directa, con viñetas. Corta por defecto, pero si el dueño pidió una lista o un total, dala completa con las cifras y nombres exactos que trajeron los especialistas (no los inventes ni los redondees).
4. Si algún especialista no pudo responder, decilo simple: "del personal no pude averiguar".
5. Como mucho 1 o 2 emojis.`;

    try {
      const sintesis = await pedirTexto({
        prompt: promptSintesis,
        quien: 'encargado-general',
        incluirReglas: false,
        config: { temperature: 0.3, maxOutputTokens: 500 },
      });
      return {
        success: true,
        response: (sintesis.ok ? sintesis.texto.trim() : '') || hallazgos.join('\n'),
        agentType: 'central',
        agentName: 'Encargado General AK',
        especialistasConsultados: progreso,
        vueltasRealizadas: 1,
        ...(algunoEnRespaldo ? { modoRespaldo: true } : {}),
      };
    } catch {
      return {
        success: true,
        response: hallazgos.join('\n\n'),
        agentType: 'central',
        agentName: 'Encargado General AK',
        especialistasConsultados: progreso,
        vueltasRealizadas: 1,
        ...(algunoEnRespaldo ? { modoRespaldo: true } : {}),
      };
    }
  }

  // ── Bucle agéntico de hasta 5 vueltas ──────────────────────────────────────
  const pasosEjecutados: string[] = [];
  const historialVueltas: string[] = [];
  let vuelta = 0;
  let respuestaFinal = '';
  let preguntaAlDueno: string | undefined;
  let fallo = false;
  let presupuestoOrdinal = 0;

  const HERRAMIENTAS_DOC = `
Herramientas disponibles:
- buscar_persona_o_prospecto(query: string)
- crear_prospecto(nombre: string, telefono?: string, tipoEvento?: string, fechaEvento?: string, invitados?: number, notas?: string)
- armar_presupuesto(nombreCliente: string, telefono?: string, tipoEvento?: string, fechaEvento?: string, invitados?: number, adultos?: number, adolescentes?: number, ninos?: number, salon?: string, servicios?: string[], notas?: string)
- leer_presupuesto(id?: string, nombreCliente?: string)
- buscar_fiestas(query: string)
- crear_tarea(fiestaId?: string, texto: string, asignadaA?: string, fechaLimite?: string)
- crear_recordatorio(mensaje: string, tipo?: string)
- preparar_whatsapp(destinatario: string, motivo?: string, nombreEvento?: string, monto?: number, detalles?: string)
- preguntar_al_dueno(pregunta: string) -> USÁ ESTA si falta un dato clave que cambia la plata o fecha.
- terminar(resumen: string) -> USÁ ESTA cuando completaste todo el trabajo.
`;

  while (vuelta < MAX_VUELTAS_POR_PEDIDO) {
    vuelta++;

    const promptVuelta = `Sos el Encargado General de AK Producciones Eventos.
El dueño te pidió: "${input.message}".

${HERRAMIENTAS_DOC}

Pasos ejecutados hasta ahora:
${historialVueltas.length > 0 ? historialVueltas.join('\n') : 'Ninguno todavía.'}

Instrucción:
Decidí el SIGUIENTE paso. Respondé ÚNICAMENTE en este formato JSON exacto:
{
  "accion": "nombre_de_herramienta",
  "argumentos": { ... },
  "pensamiento": "explicación corta de lo que vas a hacer en criollo"
}`;

    try {
      const decisionRaw = await pedirTexto({
        prompt: promptVuelta,
        quien: 'encargado-general',
        incluirReglas: false,
        config: { temperature: 0.2, maxOutputTokens: 600 },
      });
      if (!decisionRaw.ok) {
        fallo = true;
        break;
      }

      const textoLimpio = decisionRaw.texto
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim();

      let decision: { accion: string; argumentos: Record<string, any>; pensamiento?: string };
      try {
        decision = JSON.parse(textoLimpio);
      } catch {
        fallo = true;
        break;
      }

      if (decision.accion === 'preguntar_al_dueno') {
        const preg: string = decision.argumentos?.pregunta || '¿Querés que avancemos con esto?';
        preguntaAlDueno = preg;
        respuestaFinal = preg;
        break;
      }

      if (decision.accion === 'terminar') {
        // El resumen del modelo no demuestra que haya ejecutado una accion.
        respuestaFinal = pasosEjecutados.length
          ? pasosEjecutados.join('\n')
          : 'No ejecute ninguna accion en la app.';
        if (!pasosEjecutados.length) fallo = true;
        break;
      }

      // Ejecutar herramienta y comprobar en base de datos
      const ejecucion = await ejecutarHerramienta(decision.accion, decision.argumentos || {}, {
        fiestaId: input.fiestaId,
        pathname: input.pathname,
        requestId: input.requestId,
        presupuestoOrdinal: decision.accion === 'armar_presupuesto' ? ++presupuestoOrdinal : undefined,
      });
      if (!ejecucion.exito) {
        fallo = true;
        respuestaFinal = `No pude completar ese paso. ${ejecucion.error || ejecucion.comprobacion || 'La accion no quedo confirmada.'}`;
        if (pasosEjecutados.length) respuestaFinal += `\nPasos anteriores confirmados:\n${pasosEjecutados.join('\n')}`;
        break;
      }
      pasosEjecutados.push(ejecucion.comprobacion || `La herramienta ${decision.accion} devolvio un resultado correcto.`);

      historialVueltas.push(
        `Vuelta ${vuelta}: Ejecuté ${decision.accion} con resultado: ${JSON.stringify(ejecucion.resultado)}. Comprobación: ${ejecucion.comprobacion || (ejecucion.exito ? 'OK' : 'Error')}`
      );
    } catch {
      fallo = true;
      break;
    }
  }

  if (!respuestaFinal) {
    respuestaFinal = pasosEjecutados.length > 0
      ? `No pude completar la coordinacion. Estos pasos si devolvieron resultado:\n${pasosEjecutados.join('\n')}`
      : 'No pude completar el pedido. No ejecute ninguna accion en la app.';
    fallo = true;
  }

  return {
    success: !fallo,
    response: respuestaFinal,
    agentType: 'central',
    agentName: 'Encargado General AK',
    especialistasConsultados: [{ id: 'central', nombre: 'Encargado General', estado: fallo ? 'error' : 'listo', resumen: respuestaFinal.slice(0, 100) }],
    vueltasRealizadas: vuelta,
    preguntasAlDueno: preguntaAlDueno ? [preguntaAlDueno] : undefined,
    pasosEjecutados,
    accionesEjecutadas: pasosEjecutados,
  };
}

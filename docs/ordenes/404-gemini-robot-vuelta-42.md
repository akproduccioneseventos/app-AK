# Orden 404 — Robot, vuelta 42 (3/12/2026): cuotas vencidas en el asistente, fechas del contrato, invitados duplicados y el gasto de Meta

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 403** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 a
3 tocan plata o quién ve qué: los revisa Claude línea por línea.

## Bloque 1 — El asistente dice lo que falta cobrar de cada cuota vencida, con el día de Uruguay (PRIMERO)
`buildFiestaFinancialBlock` (`src/ai/flows/multiagent-flow.ts` ~296-310) muestra `c.monto` (la cuota entera aunque se
haya cobrado una parte) y decide "vencida" con `new Date(c.fechaVencimiento) < now`: "AAAA-MM-DD" es medianoche de
Greenwich, así que a las 21 del día anterior ya figura vencida. Cuota de $100.000 con $60.000 cobrados → dice $100.000.
**Corregido el 3/12 (orden 405):** `cuotasVencidas` (`src/lib/multiagent/contexto-negocio.ts` ~208-215) **también está mal**:
lee `monto` y `montoPagado`, que `CuotaPlanPagoContrato` (`src/types/fiesta.ts` ~1777-1787) no tiene, y mira el estado
`'pagado'`, que no existe. La regla buena: `diaUruguay` para el vencimiento, estado `'completada'` = cobrada, y lo que falta
es `(esCuotaClave ? montoObjetivo ?? montoMinimo : montoMinimo) - montoAcumulado`. Una función compartida
`cuotasVencidasConFalta` y que las dos la llamen.

## Bloque 2 — El contrato impreso muestra el día de cada cuota
`src/components/panels/doc--contrato-servicio.tsx` (~586): `new Date(cuota.fechaVencimiento).toLocaleDateString(...)` con
"2026-12-01" imprime "30 nov". Usá `formatUruguayDateString` (`src/lib/utils.ts`) o `parseUruguayDate`.

## Bloque 3 — El resumen de la madrugada no muestra títulos de plata a quien no ve plata
`getBandejaAsistenteAction` (`src/app/actions/asistente-proactivo.actions.ts` ~58-66) devuelve `resumen` (con los títulos
de lo agregado, `src/app/api/cron/asistente-proactivo/route.ts` ~297) a cualquiera del equipo; las propuestas de plata se
filtran, pero sus títulos ("Confirmar gasto / solicitud de Juan Pérez") salen en el resumen. Sin plata, `detalles` se
filtra con la misma regla que las propuestas (`puedeVerLaPropuesta` de la orden 397, o la que exista), en una función
`resumenSinPlata`.

## Bloque 4 — Agregar un invitado desde el portal no lo duplica al reintentar
`src/app/portal/mesas/mesas-del-cliente.tsx` (~132-141) llama `addInvitadoFiestaActual` sin `{ idIntento }`; si se corta la
respuesta y el cliente toca "Agregar" de nuevo, quedan dos "Ana Pérez" (sube el conteo y la comida). Hacé como el panel del
equipo (`src/components/fiestas/panels/invitados.tsx` ~353): un `idIntento` por intento que se reusa al reintentar
(`usarIntento`/`terminarIntento`).

## Bloque 5 — Si Meta falla, el gasto del día no queda en $0
`guardarMetricasDelDia` (`src/lib/presencia-digital/guardado-diario.ts` ~34-57): `getMetaAdsSummary(...).catch(() => null)`
y el día se guarda con gasto 0 (`src/lib/presencia-digital/metricas-historicas.ts` ~68); como ya hay día guardado (~39), no
se reintenta y la corrida queda en verde. Con `adsSummary` null el gasto va `null` (no 0) y el resultado devuelve
`anunciosFallaron: true`, que la ruta (`src/app/api/cron/metricas-de-redes/route.ts` ~46) toma como fallo. Y si
`esLecturaFallida(history)`, no se escribe nada.

## Barrido en toda la app
- **Pregunta 317** (dos funciones que cuentan lo mismo, cada una a su manera): buscá en `src/ai/flows/` y `src/lib/multiagent/`
  las que filtran cuotas, cobros o saldos sin llamar a la función compartida. Plata: listalo, lo revisa Claude.
- **Pregunta 318** (un resumen que muestra títulos de lo que la lista esconde): buscá `resumen`/`detalles` armados con
  `.titulo` de propuestas, avisos o tareas, y mirá si pasan por el mismo filtro de permiso.
- **Pregunta 319** (un dato que falta guardado como cero): buscá `?.totalSpend || 0`, `?.total || 0` en lo que se guarda en un
  historial.
- **Pregunta 264**, caso nuevo: el contrato impreso. **Pregunta 58**, caso nuevo: el portal sin `idIntento`.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-asistente-cuenta-lo-que-falta.test.ts`: cuota con `montoMinimo` 100.000, `montoAcumulado` 60.000 y estado `parcial`, vencida el
  20/11 → $40.000 en las dos (contexto-negocio y multiagent-flow); vence mañana
  consultada a las 22 → no figura vencida.
- `src/__tests__/el-resumen-no-muestra-plata.test.ts`: perfil NOCHE → el resumen no trae "Confirmar gasto".
- `src/__tests__/el-portal-no-duplica-invitados.test.ts`: mismo `idIntento` dos veces → un invitado.
- `src/__tests__/el-gasto-de-meta-no-queda-en-cero.test.ts`: Meta falla → gasto `null` y la corrida no queda en verde.

```comprobar
usa: cuotasVencidasConFalta en src/ai/flows/multiagent-flow.ts
usa: cuotasVencidasConFalta en src/lib/multiagent/contexto-negocio.ts
no-usa: new Date(cuota.fechaVencimiento).toLocaleDateString en src/components/panels/doc--contrato-servicio.tsx
usa: resumenSinPlata en src/app/actions/asistente-proactivo.actions.ts
usa: idIntento en src/app/portal/mesas/mesas-del-cliente.tsx
usa: anunciosFallaron en src/lib/presencia-digital/guardado-diario.ts
usa: anunciosFallaron en src/app/api/cron/metricas-de-redes/route.ts
prueba: src/__tests__/el-asistente-cuenta-lo-que-falta.test.ts
prueba: src/__tests__/el-resumen-no-muestra-plata.test.ts
prueba: src/__tests__/el-portal-no-duplica-invitados.test.ts
prueba: src/__tests__/el-gasto-de-meta-no-queda-en-cero.test.ts
```

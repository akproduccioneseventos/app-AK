# Orden 411 — Robot, vuelta 49 (4/12/2026): el comprobante aceptado que no anota el gasto, la lista final con el día de Greenwich, la IA que se gasta en vano y tres avisos que no cumplen

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 410** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y
3 son plata: los revisa Claude línea por línea.

## Bloque 1 — Aceptar un comprobante en la bandeja del asistente anota el gasto (PRIMERO)
El comprobante que llega por WhatsApp queda como propuesta `tipoPropuesta: 'gasto_boleta'` con su `monto`
(`src/lib/asistente/por-whatsapp.ts` ~340-349 y ~555-561), **sin** `accion`. Al aceptarla,
`src/lib/asistente/propuestas-service.ts` (~303-307) sólo ejecuta algo `if (propuesta.accion)`: la marca aceptada y dice
"Propuesta aceptada con éxito." sin anotar ningún gasto. Ticket de $4.500 aceptado → la lista de gastos no cambia.
- La regla es "el dueño confirma o corrige el monto desde la app" (dice la propia propuesta, ~345): aceptar un
  `gasto_boleta` abre el formulario de gasto que ya existe con proveedor, fecha, categoría y monto **cargados** desde la
  propuesta (función `gastoDesdeLaBoleta`), y guarda con `saveGastoGeneral` (`src/app/actions/gastos.ts` ~58). La
  propuesta pasa a aceptada **sólo** si el gasto se guardó.
- Si se acepta desde un lugar sin formulario (Centro de control, `src/app/actions/centro-de-control.ts`), el mensaje dice
  "Abrí la propuesta para confirmar el monto" y no la marca aceptada.
- Nada se anota solo: lo confirma la persona que toca Guardar.

## Bloque 2 — "La lista final ya venció" se calcula con el día de Uruguay
`diasParaElEvento` (`src/lib/budget/cambio-de-invitados.ts` ~55-60) arma `referencia` con
`hoy.getFullYear()/getMonth()/getDate()`, y en el servidor (`src/app/actions/fiesta/portal.actions.ts` ~1564, sin `hoy`) eso
es el día de Greenwich: a las 22 h del 4/12 en Uruguay, con la fiesta el 11/12, da 6 días y dice que la lista final venció.
Armá `referencia` con `hoyEnUruguay()` (`src/lib/utils.ts`) partido en año, mes y día (función `diaDeHoyEnUruguay`).

## Bloque 3 — La pasada de comentarios no gasta IA en lo que no va a poder publicar
`src/lib/social-media/comments-backfill.ts`:
- Reseñas de Google (~1158-1175): `armarAgradecimientoComentario` (IA) se llama **antes** de mirar si hay credenciales
  (`creds.accessToken && creds.accountLocationId`, ~1173). Sin credenciales, o si la publicación falla, no queda ninguna
  marca y la pasada diaria (~1412-1421, que recorre todos los comentarios, sin el tope `MAX_REVISIONES_POR_CORRIDA` ~529)
  vuelve a llamar a la IA en cada corrida. Con 60 reseñas sin contestar son 60 llamadas por corrida, todos los días.
- Meta (~421-423): igual, la IA antes de `postReplyToMetaComment`.
- Mirá las credenciales **antes** de llamar a la IA. Si la publicación falla, guardá en el comentario
  `ultimoIntentoRespuestaAt` y no se vuelve a intentar hasta 24 h después (función `sePuedeReintentarRespuesta`). La pasada
  diaria usa también `MAX_REVISIONES_POR_CORRIDA`.

## Bloque 4 — Tres avisos que dicen más de lo que pasa
- **Marquesina** (`src/components/panels/portal--muro-social.tsx` ~664-672): `sendRemoteCommand(...)` sin `await` y
  enseguida "Marquesina enviada a pantalla 📡"; si falla salen los dos carteles. Esperá el resultado y mostrá "enviada"
  sólo si salió (que `sendRemoteCommand`, ~203-215, devuelva `success`).
- **Aviso de llegada** (`src/app/portal/page.tsx` ~423): "El organizador fue notificado de tu llegada." y
  `notifyClientArrival` (`src/app/actions/fiesta/live.actions.ts` ~66-75) sólo prende `enCamino`: si la pantalla en vivo
  está cerrada, nadie se entera. Que además cree un aviso interno para el equipo de la fiesta con `createNotification`
  ("Los protagonistas de <fiesta> están llegando"), en una función `avisarLlegadaAlEquipo`. Es un aviso de la app, no sale
  nada para afuera.
- **Recepción sin señal** (`src/app/recepcion/[fiestaId]/RecepcionClient.tsx` ~30-42, ~73 y ~101): "Se sincronizará
  automáticamente al volver internet", pero la cola sólo se vacía con el evento `online` con la pantalla abierta. Si se
  recarga o se cierra antes, los ingresos quedan en el aparato. Vaciá la cola también **al abrir** la pantalla si hay señal
  (función `mandarLosIngresosPendientes`), y mostrá "N ingresos esperando señal" mientras haya.

## Barrido en toda la app
- **Pregunta 343** (una propuesta que se acepta sin ninguna acción que haga lo que propone): buscá en
  `src/lib/asistente/` los `tipoPropuesta:` de propuestas creadas sin `accion` y mirá qué pasa al aceptarlas. Plata:
  listalo, lo revisa Claude.
- **Pregunta 344** (la IA se llama antes de saber si el resultado se va a poder usar, o sin marca para no repetir):
  buscá en `src/lib/` las llamadas a `armar…`/`pedirTexto` seguidas de un `if (creds` o de una publicación cuyo fallo no
  se guarda.
- **Pregunta 345** (una cola sin conexión que sólo se vacía con el evento `online`): buscá `flushOfflineQueue` en
  `src/app/` y `src/components/` y mirá si también corre al abrir la pantalla.
- **Pregunta 264**, caso nuevo: `diasParaElEvento`. **Pregunta 324**, caso nuevo: la marquesina. **Pregunta 339**, caso
  nuevo: el aviso de llegada.

## Qué tiene que comprobar cada prueba
- `src/__tests__/aceptar-la-boleta-anota-el-gasto.test.ts`: aceptar un `gasto_boleta` de $4.500 sin guardar el gasto →
  la propuesta no queda aceptada; guardando → hay un gasto de $4.500.
- `src/__tests__/la-lista-final-cuenta-dias-de-uruguay.test.ts`: `hoy` = 2026-12-05T01:00:00Z y evento 2026-12-11 → 7 días.
- `src/__tests__/la-ia-no-se-gasta-en-vano.test.ts`: reseña de 5 estrellas sin credenciales → no se llama a
  `armarAgradecimientoComentario`; una publicación fallida no se reintenta en la corrida siguiente.

```comprobar
usa: gastoDesdeLaBoleta en src/lib/asistente/propuestas-service.ts
usa: diaDeHoyEnUruguay en src/lib/budget/cambio-de-invitados.ts
usa: sePuedeReintentarRespuesta en src/lib/social-media/comments-backfill.ts
no-usa: toast({ title: 'Marquesina enviada a pantalla 📡' }); en src/components/panels/portal--muro-social.tsx
usa: avisarLlegadaAlEquipo en src/app/actions/fiesta/live.actions.ts
usa: mandarLosIngresosPendientes en src/app/recepcion/[fiestaId]/RecepcionClient.tsx
prueba: src/__tests__/aceptar-la-boleta-anota-el-gasto.test.ts
prueba: src/__tests__/la-lista-final-cuenta-dias-de-uruguay.test.ts
prueba: src/__tests__/la-ia-no-se-gasta-en-vano.test.ts
```

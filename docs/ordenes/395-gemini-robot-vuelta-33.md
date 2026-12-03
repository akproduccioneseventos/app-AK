# Orden 395 — Robot, vuelta 33 (3/12/2026): el tope de invitados del contrato, testimonios inventados, y la reunión sin fecha

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 394** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 1 es
plata: lo revisa Claude línea por línea.

## Bloque 1 — Subir invitados: el tope es el del contrato vigente, 20% (PRIMERO)
El contrato que firma el cliente (`src/lib/contract-template.ts` ~57, cláusula f) dice "hasta un veinte por ciento
(20%)", y las preguntas frecuentes del portal (`src/data/preguntas-frecuentes-contrato.ts` ~46) también. La app sigue con
el número del contrato viejo (lo cambió la orden 101): `src/lib/budget/cambio-de-invitados.ts` ~21
`TOPE_DE_AUMENTO = 0.30`, y el aviso (~101) dice "El contrato permite subir hasta … (un 30% sobre …)". Con 100
contratados el contrato cubre 120 y la app deja 130 diciendo que el contrato lo permite.
- `TOPE_DE_AUMENTO = 0.20`, y el comentario de arriba (~1-15) cita el texto vigente de la cláusula, no el viejo.
- El aviso arma el porcentaje desde la constante, con una función `porcentajeDeAumentoDelContrato()` (devuelve `20`):
  ningún "30%" escrito a mano.
- `src/__tests__/cambio-de-invitados.test.ts` (~24) espera `0.20`, y suma: 100 contratados → 120 entra, 121 es
  "fuera-de-contrato".
- Nueva prueba `src/__tests__/el-tope-de-invitados-es-el-del-contrato.test.ts`: lee `contract-template.ts`, saca el
  porcentaje de la cláusula de aumento y lo compara con `TOPE_DE_AUMENTO * 100`. Si alguien cambia uno sin el otro, rojo.
- `docs/YA-RESUELTO.md` (~7592) cita el contrato con 30%: corregí esa línea al 20%.

## Bloque 2 — Si la IA falla, no se inventa un testimonio del cliente
`src/ai/flows/generate-testimonial-flow.ts` (~20-31, `buildFallback`) arma "Fulano celebró su … sin estrés" y lo
devuelve (~68, ~62) cuando la IA falla. `src/lib/feedback/resumen-feedback.ts` (~81-91) lo guarda como testimonio
sugerido del cliente, sin marca: el dueño ve un texto que la clienta nunca dijo, y con "sin estrés" (promesa prohibida).
- Sacá `buildFallback`. Con la IA caída o con el tope, el flujo devuelve `{ testimonial: '', shortQuote: '', error: 'No
  se pudo armar el testimonio con IA; probá más tarde' }`.
- Si hay comentario real, la sugerencia muestra **la frase literal del cliente** (`comments` recortado a 280 caracteres,
  entre comillas), con `origen: 'texto-del-cliente'`; si la armó la IA, `origen: 'ia'`. La tarjeta de
  `src/components/settings/panels/feedback.tsx` muestra "Redactado por IA" o "Palabras del cliente".
- Sin comentario y sin IA, no hay sugerencia.

## Bloque 3 — Encuestas no vuelve a pagar la IA cada vez que se abre
`src/components/settings/panels/feedback.tsx` (~56) llama a `getResumenFeedbackMensualAction()` en `loadData`, que corre al abrir y después de cada
acción (~90, ~100, ~128, ~152, ~359). `src/lib/feedback/resumen-feedback.ts` (~77) genera hasta 3 testimonios nuevos en cada llamada: tres
encuestas buenas y dos guardados son 9 llamadas a la IA por los mismos tres textos.
- Los testimonios sugeridos se guardan por `feedbackId` en `testimonios-sugeridos.json` con `mutateGenericJsonArray`
  (`src/lib/generic-json-store.ts`). Antes de llamar a la IA se busca ahí con `testimonioYaSugerido(feedbackId)`; si está,
  se usa.
- Con la lectura fallida (`esLecturaFallida`) no se llama a la IA: se muestra "No se pudieron leer las sugerencias".
- Después de aprobar o borrar un testimonio, `loadData` no vuelve a pedir el resumen mensual: una función
  `recargarSoloLaLista` recarga sólo la lista.

## Bloque 4 — Agendar una reunión sin fecha pregunta la fecha
`src/app/actions/multiagent.ts` (~810): si la IA no trae fecha, `startIso` es "ahora" en hora de Greenwich; el aviso
(~822) dice "para el 2026-12-04T00:40:00.000Z" (a las 21:40 de Uruguay ya es otro día), y `endIso` = `startIso` (dura
cero minutos).
- Sin `datos.fecha` ni `datos.startIso`: devolver `success: false` con "¿Para qué día y hora la agendo?", sin agendar.
- El aviso muestra la fecha con `fechaHoraLegibleEnUruguay(startIso)` (nueva, en `src/lib/utils.ts`, con
  `timeZone: 'America/Montevideo'`, "jueves 4/12 a las 18:00").
- Sin fin, la reunión dura una hora.

## Bloque 5 — El texto de Threads entra con el enlace
`src/lib/social-media/social-one-touch-helper.ts` (~115-119) recorta a 490 y **después** suma el enlace: 480 caracteres +
un enlace de 88 son 570, y Threads corta el final, que es el enlace. Hacé como X (~98-106): reservá `link.length + 2`
dentro de los 500 antes de recortar. Y `src/lib/social-media/threads-publisher.ts` (~38) no corta en silencio: si el
texto pasa de 500, devuelve el error "El texto para Threads pasa de 500 caracteres".

## Bloque 6 — El borrador del contrato del salón no pisa un texto guardado en el medio
`src/components/panels/doc--contrato-salon.tsx` (~96-102) decide escribir el borrador con la lectura del principio; si
otro guardó en el medio, `updateContratoFiestaActual` (`src/app/actions/fiesta-actual.ts` ~159-180) lo pisa. Sumá a
`updateContratoFiestaActual` un parámetro `soloSiNoHayTexto` que se mira **adentro** de la escritura (con
`actualizarFiesta`, como el control del contrato firmado): si ya hay `contratoSalonTexto`, no escribe y devuelve el
guardado, y la pantalla muestra ese.

## Barrido en toda la app
- **Pregunta 284** (un número del contrato copiado a mano en el código): buscá en `src/lib/budget/` y
  `src/app/actions/` porcentajes y plazos escritos en avisos (`un \d+%`, `\d+ días`) y comparalos con
  `src/lib/contract-template.ts`. Plata: listalo, lo revisa Claude.
- **Pregunta 285** (cuando la IA falla, un texto armado se muestra como si fuera de una persona): buscá en `src/ai/flows/`
  los `fallback` que devuelven texto en primera persona o atribuido a un cliente.
- **Pregunta 286** (la IA se paga cada vez que se abre una pantalla): buscá en `src/lib/` los `for` que llaman a un
  `generate…Flow(` sin buscar antes un resultado guardado, y quién los llama al abrir una pantalla.
- **Pregunta 287** (un recorte que suma algo después de recortar): buscá `.slice(0,` seguido de `+=` en
  `src/lib/social-media/` y `src/lib/presencia-digital/`.
- **Pregunta 288** (un borrador que se escribe solo, decidido con la lectura del principio): buscá en `src/components/`
  `if (!guardado` seguido de un `await update…(`.
- **Pregunta 264**, caso nuevo: `|| new Date().toISOString()` como fecha por defecto de una cita.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-tope-de-invitados-es-el-del-contrato.test.ts`: el porcentaje de la cláusula y la constante son el
  mismo; 100 → 121 es "fuera-de-contrato".
- `src/__tests__/la-ia-caida-no-inventa-testimonios.test.ts`: con `pedirTexto` fallando, `generateTestimonialFlow`
  devuelve `testimonial: ''`; con comentario, la sugerencia trae la frase literal y `origen: 'texto-del-cliente'`.
- `src/__tests__/encuestas-no-paga-la-ia-dos-veces.test.ts`: dos llamadas al resumen con las mismas encuestas → la IA se
  llama una vez por encuesta.
- `src/__tests__/la-reunion-sin-fecha-pregunta.test.ts`: sin fecha → `success: false` y no agenda; con fecha
  "2026-12-04T21:00:00Z" el aviso dice "jueves 4/12 a las 18:00".
- `src/__tests__/threads-entra-con-el-enlace.test.ts`: 480 caracteres + enlace de 88 → ≤ 500 y termina con el enlace.

```comprobar
usa: TOPE_DE_AUMENTO = 0.20 en src/lib/budget/cambio-de-invitados.ts
usa: porcentajeDeAumentoDelContrato en src/lib/budget/cambio-de-invitados.ts
no-usa: buildFallback en src/ai/flows/generate-testimonial-flow.ts
usa: texto-del-cliente en src/lib/feedback/resumen-feedback.ts
usa: testimonioYaSugerido en src/lib/feedback/resumen-feedback.ts
usa: recargarSoloLaLista en src/components/settings/panels/feedback.tsx
usa: Redactado por IA en src/components/settings/panels/feedback.tsx
usa: Para qué día y hora la agendo en src/app/actions/multiagent.ts
usa: fechaHoraLegibleEnUruguay en src/app/actions/multiagent.ts
usa: pasa de 500 caracteres en src/lib/social-media/threads-publisher.ts
no-usa: text.slice(0, 487) en src/lib/social-media/social-one-touch-helper.ts
usa: soloSiNoHayTexto en src/components/panels/doc--contrato-salon.tsx
usa: soloSiNoHayTexto en src/app/actions/fiesta-actual.ts
prueba: src/__tests__/el-tope-de-invitados-es-el-del-contrato.test.ts
prueba: src/__tests__/la-ia-caida-no-inventa-testimonios.test.ts
prueba: src/__tests__/encuestas-no-paga-la-ia-dos-veces.test.ts
prueba: src/__tests__/la-reunion-sin-fecha-pregunta.test.ts
prueba: src/__tests__/threads-entra-con-el-enlace.test.ts
```

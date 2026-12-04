# Orden 406 — Robot, vuelta 44 (3/12/2026): respuestas que dicen "enviada" sin mandar nada, el llamado de impresión, el aviso de la noche, las tareas de hoy, lo interno del presupuesto y las alergias

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 405** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 4 y
5 tocan plata y comida: los revisa Claude línea por línea.

## Bloque 1 — "Mandar" en la bandeja de Presencia digital no dice "enviada" si no salió nada (PRIMERO)
`src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx` (~1234-1256): los botones "Mandar" y "Editar" de
"Respuesta propuesta por IA" muestran "Respuesta enviada al canal" / "Respuesta editada y enviada" y sólo cambian el
estado en la pantalla (`setBandejaMensajes`). No se llama a ninguna acción: el prospecto nunca recibe nada y el mensaje
queda como contestado.
- Regla del dueño: preparar sí, mandar no; la respuesta la manda una persona **desde su canal**. Que "Mandar" deje la
  respuesta **a un toque** (función `abrirRespuestaEnElCanal`): copia el texto al portapapeles y abre la conversación
  (WhatsApp con `https://wa.me/<telefono>?text=<texto>`; Instagram y Messenger, el enlace de la conversación si el mensaje
  lo trae, si no la bandeja de Meta Business Suite). El aviso dice la verdad: "Texto copiado: pegalo y mandalo en
  Instagram". Lo mismo "Editar", con el texto editado.
- El mensaje recién pasa a `contestado_persona` cuando la persona toca "Ya lo contesté" (botón nuevo), no al abrir.
- No se agrega envío automático por la API de Meta.

## Bloque 2 — "Llamar" en la impresión desde el celular mira si se guardó
`src/app/evento/impresion/[fiestaId]/page.tsx` (~511-516): `await updateMobilePrintStatus(fiestaId, req.id,
'ready').catch(() => undefined);` y después pone el pedido "Listo para retirar" y anuncia el número. Si falla (sin señal,
sin permiso), la tarjeta vuelve sola a "En cola" en el próximo refresco y el número ya se anunció. Hacé como "Impreso"
(~206): mirá `res.success`; si falló, aviso "No se pudo marcar el #N: probá de nuevo" y **no** se pasa a listo ni se
llama (función `llamarSiSeGuardo`).

## Bloque 3 — "Mi día" pone en "Hoy" las tareas que vencen hoy
`src/app/(app)/mi-dia/page.tsx` (~90): `tarea.fechaLimite <= hoyStr` compara texto: las tareas del sistema guardan
`fechaLimite` con hora (`src/lib/fiesta/tareas-sistema.ts` ~65-183, `.toISOString()`), y `"2026-12-03T00:00:00.000Z" <=
"2026-12-03"` da falso: la tarea que vence **hoy** cae en "Próximos días". Compará por día con `diaDeLaTarea` (función
nueva: si trae hora, el día de Uruguay con `hoyEnUruguay(new Date(valor))`; si es `AAAA-MM-DD`, tal cual). La orden 385
arregla cómo se guarda; esto es cómo se compara, y hace falta igual.

## Bloque 4 — El enlace del presupuesto no le manda al cliente lo interno
`getPresupuestoById` (`src/app/actions/presupuestos.ts` ~276): con el enlace del cliente (token válido, sin sesión del
equipo) devuelve el presupuesto **entero**: `marketingMarkupPercent` (deja ver el descuento armado), `acquisition` y, en
cada pago, `comisionProveedor`, `recargoFinanciero`, `montoReintegrado` y `proveedorPagoId`. La pantalla
`src/app/(app)/presupuestos/[id]/ver/page.tsx` no los usa (comprobado: `marketingMarkupPercent` sólo lo leen el armado
del presupuesto, `contract-builder.ts` y `budget-audit.ts`).
- Por el camino del token, `sinLoInterno(encontrado)`: saca esos campos. Con sesión del equipo, como hoy.

## Bloque 5 — El aviso de alergias encuentra el plato con tilde y los nombres de todos los días
`src/lib/catering/choques-alergias.ts` (~16): el texto del plato sólo pasa por `toLowerCase()`, y las listas son cortas.
"Ensalada de maní" con un invitado con alergia a frutos secos no avisa (`mani` ≠ `maní`); "Camarones", tampoco.
- El texto del plato pasa por `.normalize('NFD').replace(/[̀-ͯ]/g, '')` antes de buscar (función
  `textoDelPlato`).
- Gluten (~25) suma: `fideo`, `noqui`, `masa`, `pizza`, `tarta`, `empanada`, `bizcochuelo`, `galleta`, `milanesa`,
  `rebozad`. Lactosa (~45) suma: `mozzarella`, `muzzarella`, `ricota`, `helado`, `dulce de leche`. Carne para
  vegetarianos (~63) suma: `bondiola`, `matambre`, `bife`, `lomo`, `costilla`, `milanesa`, `morcilla`, `salchicha`,
  `hamburguesa`, `cordero`, `pato`, `panceta`, `salame`, `atun`. Mariscos (~83): `camaron` ya coincide con "camarones" una
  vez sin tildes; sumá `langostino`, `calamar`, `mejillon`.
- Cuidado: `pan` ya está y coincide con "panceta": no importa (avisar de más en alergias es lo seguro).

## Bloque 6 — El aviso de la noche que no salió no deja la tarea en verde
`src/app/api/cron/asistente-proactivo/route.ts` (~305-307) guarda `avisosOperativos` de `enviarAvisosOperativosWhatsApp`
y no mira sus `motivos` (`src/lib/asistente/avisos-operativos-whatsapp.ts` ~43, ~52, ~77, ~103: sin conexión, sin
destinatario, Meta rechazó). Esos avisos van **sólo** por WhatsApp (~321 los saca del aviso al dueño), así que si no salen
nadie se entera y la tarea se marca corrida (~371). Si había avisos para mandar y `motivos` no está vacío (o hay
envíos inciertos), se suman a `fallos` con el texto "Avisos de la noche sin entregar: <motivo>" (función
`fallosDeLosAvisosDeNoche`). Sin avisos para mandar, no es falla.

## Barrido en toda la app
- **Pregunta 323** (un aviso de "enviado" sin ninguna acción que mande): buscá `toast(` con `enviad` en `src/app/` y
  `src/components/` y mirá si en el mismo `onClick` se llama una acción.
- **Pregunta 324** (un `.catch(() => undefined)` y después la pantalla como si hubiera salido): buscá
  `.catch(() => undefined);` seguido de un `set…(` en `src/app/` y `src/components/`.
- **Pregunta 325** (una fecha con hora comparada como texto contra un día): buscá `<= hoyStr`, `< hoyStr`, `>= hoyStr`
  en `src/` y mirá si el campo puede traer hora.
- **Pregunta 326** (lo que devuelve un enlace del cliente, ¿lleva campos internos?): por cada acción que acepta un
  `token` o `accessKey` en `src/app/actions/`, mirá si devuelve el registro entero. Plata: listalo, lo revisa Claude.
- **Pregunta 328** (un resultado con `motivos` que la tarea no mira antes de marcarse corrida): buscá en
  `src/app/api/cron/` los `= await enviar…(` cuyo resultado no se vuelve a leer antes de `marcarCorrida`.
- **Pregunta 327** (buscar palabras en un texto con tildes sin sacarlas): buscá `.toLowerCase()` seguido de una
  expresión con palabras en español en `src/lib/`. Comida: listalo, lo revisa Claude.

## Qué tiene que comprobar cada prueba
- `src/__tests__/la-bandeja-no-dice-enviada.test.ts`: tocar "Mandar" no muestra "enviada al canal" y deja el texto
  copiado; el mensaje sigue sin contestar hasta "Ya lo contesté".
- `src/__tests__/llamar-mira-si-se-guardo.test.ts`: con `updateMobilePrintStatus` devolviendo `success: false`, el pedido
  no pasa a listo y no se anuncia.
- `src/__tests__/mi-dia-pone-hoy-lo-de-hoy.test.ts`: `fechaLimite` `"2026-12-03T00:00:00.000Z"` el 3/12 a las 10 → "Hoy".
- `src/__tests__/el-enlace-del-presupuesto-no-lleva-lo-interno.test.ts`: con token, la respuesta no trae
  `marketingMarkupPercent` ni `comisionProveedor`; con sesión del equipo, sí.
- `src/__tests__/los-avisos-de-noche-no-quedan-en-verde.test.ts`: aviso de programa sin conexión de WhatsApp → la
  respuesta no es `ok` y la tarea no se marca corrida; sin avisos → `ok`.
- `src/__tests__/las-alergias-ven-los-platos-con-tilde.test.ts`: "Ensalada de maní" + alergia a frutos secos → aviso;
  "Bondiola al horno" + vegetariano → aviso; "Pizza con mozzarella" + sin lactosa → aviso.

```comprobar
no-usa: Respuesta enviada al canal en src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx
usa: abrirRespuestaEnElCanal en src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx
usa: llamarSiSeGuardo en src/app/evento/impresion/[fiestaId]/page.tsx
usa: diaDeLaTarea en src/app/(app)/mi-dia/page.tsx
usa: sinLoInterno en src/app/actions/presupuestos.ts
usa: textoDelPlato en src/lib/catering/choques-alergias.ts
usa: bondiola en src/lib/catering/choques-alergias.ts
usa: fallosDeLosAvisosDeNoche en src/app/api/cron/asistente-proactivo/route.ts
prueba: src/__tests__/los-avisos-de-noche-no-quedan-en-verde.test.ts
prueba: src/__tests__/la-bandeja-no-dice-enviada.test.ts
prueba: src/__tests__/llamar-mira-si-se-guardo.test.ts
prueba: src/__tests__/mi-dia-pone-hoy-lo-de-hoy.test.ts
prueba: src/__tests__/el-enlace-del-presupuesto-no-lleva-lo-interno.test.ts
prueba: src/__tests__/las-alergias-ven-los-platos-con-tilde.test.ts
```

# Orden 385 — Robot, vuelta 23 (3/12/2026): fechas de tareas, publicar al crear, barra, estaciones y precios del bot

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 y 384** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código.

## Bloque 1 — Las tareas del día de la fiesta no vencen la noche anterior
`src/lib/fiesta/tareas-sistema.ts` (~19): `new Date(fechaEventoStr)` con "AAAA-MM-DD" da medianoche de Greenwich = 21:00
del día anterior en Uruguay. "Check-in final del salón y montaje" (~183, `fechaLimite: eventDate.toISOString()`) sale con
la fecha de la víspera y se pinta vencida desde las 21:00; lo mismo todas las `subDays(eventDate, N)` (~65-171).
Usá `parseUruguayDate` de `src/lib/utils.ts` para leer la fecha y guardá cada `fechaLimite` al mediodía de Uruguay.

## Bloque 2 — Los botones 0 a 10 de la encuesta se pueden tocar
`src/app/feedback/[fiestaId]/page.tsx` (~37): `w-9 h-9` (36 px). Pasalos a `h-10 w-10` (40 px). La fila ya se parte
en líneas: no la toques.

## Bloque 3 — Elegir "Publicado" al crear una publicación, publica
`src/components/social-media/NewPostDialog.tsx`: con "Estado Inicial: Publicado" el post se guarda ya como `Publicado`
(`src/app/actions/social-media.ts` ~176) y después `publicarPosteoAhoraAction` lo rechaza porque
`reclamarParaPublicarAhora` (`src/lib/presencia-digital/publicador.ts` ~95) no reclama lo que ya está `Publicado`. Queda
"Publicado" sin haber salido (y puede aparecer en la galería pública) y el cartel dice "ya salió".
- En el diálogo (~328 y ~340): si se eligió "Publicado", se guarda como `Programado` con fecha de ahora y recién
  después se llama `publicarPosteoAhoraAction`.
- En `src/app/actions/social-media.ts`, al crear, **nunca** se acepta `status: 'Publicado'` (pasa a `Programado`): el
  único que pone "Publicado" es el publicador.

## Bloque 4 — Cancelar un pedido de la barra sin base no devuelve las botellas dos veces
`src/app/actions/fiesta/barra-tecnologica.actions.ts`, `updateBarDrinkOrderStatusInternal`, camino de respaldo
(~1327-1348): decide con `stockRestoredAt` leído afuera, llama `reponerStock` (~1340) **antes** de
`saveFallbackOrders` (~1345). Si el guardado falla o dos cancelan a la vez, se repone dos veces.
- La decisión va adentro del cambio de `saveFallbackOrders`: con `actuales`, el que encuentra el pedido sin
  `stockRestoredAt` lo marca y anota que le toca reponer; `reponerStock` corre **después** de que el guardado salió y
  sólo en la llamada que lo marcó.
- Lo mismo en `changeBarDrinkOrder` (~1237-1258) para el pedido viejo.

## Bloque 5 — Guardar Entretenimiento no pisa lo que cambió otro
`src/components/fiestas/panels/entretenimiento.tsx` (carga una vez ~822-837, `saveNow` ~932-942 manda todo `data`) y
`saveEntretenimientoFiesta` en `src/app/actions/fiesta/entretenimiento.actions.ts` (~206-258, `...modNext` gana en todo).
Si otro desactivó una estación mientras el panel estaba abierto, Guardar la vuelve a activar.
- El panel guarda lo que leyó al abrir (`inicial`) y manda **sólo los campos que cambió** por módulo (diferencia
  contra `inicial`). La acción aplica esos campos sobre lo guardado (`modActual`), no el módulo entero.
- Después de guardar, la pantalla muestra lo que quedó en la base (la respuesta), no `data`.

## Bloque 6 — El interruptor de precios también calla al asistente de WhatsApp
Decisión del dueño (24/11): el interruptor `mostrarPrecios` (`src/app/actions/armado-rapido.ts`, ~28) esconde el precio
de cada servicio **en todo lo que ve el prospecto**. `src/lib/whatsapp/asistente-de-prospectos.ts` (~362-382) arma
"Precio de lista: $…" por salón y servicio sin mirarlo. Si `mostrarPrecios` es `false`, no se manda ningún precio a la
IA y la regla del texto (~433) dice que el precio se ve en el presupuesto y en la reunión. Encendido, queda como hoy
(decisión del 14/11: si insiste, el precio de lista).

## Bloque 7 — El asistente no contesta "al día" sin mirar
`src/lib/agentes/motor-agentes.ts` (~1030), `consultarAsistenteAK`: ante "contab", "cobro", "debe" o "saldo" contesta
"Revisión contable: $ al día" sin leer nada. Que lea los saldos con `calcularDeudas` de
`src/lib/multiagent/contexto-negocio.ts` y diga el total pendiente; si la lectura falla, "No pude leer los cobros".
La prueba `src/__tests__/los-dots-de-ak-respetan-las-cuatro-reglas.test.ts` la usa: adaptala sin sacar sus casos.

## Nota para la orden 356, bloque 1
Donde dice que la seña del contrato "queda en blanco sin pagos": no queda en blanco, cae a `seniaDelContrato`. El
error real es que toma el **primer cobro** de la primera factura (`doc--contrato-servicio.tsx` ~44-48) sin mirar
`esReciboDeSena`. Arreglalo así: la seña sale del recibo marcado `esReciboDeSena`; si no hay, `seniaDelContrato`.

## Barrido en toda la app
- **Pregunta 264** (fecha "AAAA-MM-DD" leída con `new Date(...)`): 16 lugares, entre ellos
  `src/components/panels/salones--club-uruguay.tsx` (154, 484, 492, 934, 937: la fiesta de hoy sale de "próximas" a
  las 21:00 del día anterior), `src/app/actions/dashboard.ts` 291, `src/app/actions/agenda.ts` 185,
  `src/app/actions/playbooks.ts` 152 y 162, `src/app/actions/customers.ts` 372, `src/app/(app)/customers/[id]/page.tsx`
  196, `src/app/invitacion/[fiestaId]/invitacion-publica-client.tsx` 216 y `src/lib/planPagos.ts` 63. Donde se compara
  con hoy o se muestra el día: `parseUruguayDate` y `hoyEnUruguay`. Donde sólo valida que sea fecha, puede quedar.
  `planPagos.ts` es plata: listalo y no lo cambies, lo revisa Claude.
- **Pregunta 265** (un interruptor que se mira en un canal y no en otro): `mostrarPrecios` y los interruptores de
  `src/app/actions/armado-rapido.ts` y Ajustes: buscá dónde se leen y si el WhatsApp, Instagram, Messenger y la web
  (los cuatro canales del asistente, orden 325) los respetan.
- **Pregunta 266** (un panel que guarda entero lo que leyó al abrir): buscá `saveNow`/`handleSave` que mandan el
  estado completo de un panel a una acción que hace `...next` sobre lo guardado, en `src/components/fiestas/panels/`.

## Qué tiene que comprobar cada prueba
- `src/__tests__/las-tareas-del-dia-no-vencen-la-noche-antes.test.ts`: fiesta "2027-03-14", la tarea de montaje tiene
  fecha 14/3 en Uruguay y no está vencida el 13/3 a las 22:00 (hora de Uruguay).
- `src/__tests__/publicar-al-crear-publica.test.ts`: crear con "Publicado" llama al publicador y el post no queda
  "Publicado" si la red falla.
- `src/__tests__/cancelar-sin-base-repone-una-vez.test.ts`: dos cancelaciones a la vez en el respaldo (base de mentira
  que devuelve copias) → `reponerStock` una vez; y con el guardado fallando → `reponerStock` no se llama.
- `src/__tests__/guardar-entretenimiento-no-pisa.test.ts`: B desactiva el Espejo, A guarda otro cambio → el Espejo
  sigue desactivado.
- `src/__tests__/el-bot-respeta-mostrar-precios.test.ts`: con `mostrarPrecios: false` el texto para la IA no tiene "$".

```comprobar
usa: parseUruguayDate en src/lib/fiesta/tareas-sistema.ts
usa: h-10 w-10 en src/app/feedback/[fiestaId]/page.tsx
usa: publicarPosteoAhoraAction en src/components/social-media/NewPostDialog.tsx
no-usa: new Date(fechaEventoStr) en src/lib/fiesta/tareas-sistema.ts
usa: mostrarPrecios en src/lib/whatsapp/asistente-de-prospectos.ts
usa: calcularDeudas en src/lib/agentes/motor-agentes.ts
usa: esReciboDeSena en src/components/panels/doc--contrato-servicio.tsx
usa: inicial en src/components/fiestas/panels/entretenimiento.tsx
usa: modActual en src/app/actions/fiesta/entretenimiento.actions.ts
usa: stockRestoredAt en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: Programado en src/app/actions/social-media.ts
prueba: src/__tests__/las-tareas-del-dia-no-vencen-la-noche-antes.test.ts
prueba: src/__tests__/publicar-al-crear-publica.test.ts
prueba: src/__tests__/cancelar-sin-base-repone-una-vez.test.ts
prueba: src/__tests__/guardar-entretenimiento-no-pisa.test.ts
prueba: src/__tests__/el-bot-respeta-mostrar-precios.test.ts
```

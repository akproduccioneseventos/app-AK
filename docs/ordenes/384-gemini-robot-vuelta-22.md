# Orden 384 — Robot, vuelta 22 (3/12/2026): respuestas dobles en redes, posteo que resucita, botellas y fechas

**Para Gemini. Va en la MISMA propuesta que la orden 383** (rama `gemini/orden-383`). Leé `docs/ANTES-DE-ENTREGAR.md`
antes de decir "terminé". Lo investigó Claude y está confirmado en el código.

## Bloque 1 — Dos sincronizaciones de comentarios a la vez mandan dos privados y dos respuestas públicas
`src/lib/social-media/comments-backfill.ts` (~1250-1280): mira `!inc.privadoEnviadoAt` sobre la copia leída al
empezar, manda con `sendPrivateReplyToMetaComment` y `postReplyToMetaComment`, y recién al final guarda
(~1451, `mutarComentarios` + `aplicarParches`). `syncCommentsFromNetworks` (~1328) no tiene candado y la llaman el botón
(`src/app/actions/comentarios-redes.ts`), el despertador (`src/app/api/cron/metricas-de-redes/route.ts`), las tareas
automáticas y `src/lib/automatico/al-entrar-a-la-app.ts`.
- Antes de mandar a Meta, **reservá el comentario en la base**: una transacción que lee el comentario y, si no tiene
  `privadoEnviadoAt` ni `privadoReservadoAt`, le pone `privadoReservadoAt = ahora`; si ya lo tiene (y la reserva tiene
  menos de 10 minutos), no se manda. Con la respuesta, se guarda `privadoEnviadoAt`; si Meta falla, se borra la reserva.
- Lo mismo para la respuesta pública con `respuestaReservadaAt`.

## Bloque 2 — Publicar un posteo borrado en el medio no lo resucita
`src/lib/presencia-digital/publicador.ts` (~524-528): si `mutarPosteo` devuelve `null` (el posteo ya no existe), hoy
reescribe la lista entera leída al empezar (`writeData(POSTS_FILE, posts, …)`), resucita el posteo y pisa lo cambiado
en el medio. Sacá ese respaldo: si devuelve `null`, se registra "el posteo se borró mientras se publicaba" y se devuelve
el resultado sin escribir nada.

## Bloque 3 — El respaldo de la barra no descuenta dos veces
`src/app/actions/fiesta/barra-tecnologica.actions.ts` (~909-927): si `descontarYGuardarEnUnaOperacion` tira error, se
pasa a `descontarStock(...)`. Si la operación sí había quedado guardada (respuesta cortada), las botellas se descuentan
dos veces. Lo mismo en el pedido del barman (~1093, mismo `if (!hechoEnUnaOperacion)`). Antes del respaldo, **volvé a leer el pedido por su id**: si ya existe, devolvelo como `yaEstaba` (con el mismo
control de `fiestaId` y `esElMismoQuePidio` de arriba) y no descuentes. Dejá el rastro con
`logger.warn('[barra-tecnologica] el pedido ya estaba guardado, no se descuenta de nuevo')`.

## Bloque 4 — La promoción nueva arranca hoy, no mañana
`src/components/settings/panels/promos.tsx` (~48-49): `new Date().toISOString().slice(0, 10)` da mañana entre las 21 y
las 24 de Uruguay. Usá `hoyEnUruguay()` de `src/lib/utils.ts` para el inicio y para el fin (hoy + 7 días en Uruguay).

## Bloque 5 — "Te avisaremos cuando esté listo" tiene que avisar
`src/app/invitacion/[fiestaId]/invitado/[guestId]/MiniQuiosco.tsx`: el cartel promete el aviso (~109) y la pantalla
sólo cambia el estado en el recuadro. Cuando un pedido del invitado pasa a `listo` entre una consulta y la siguiente
(la de cada 5 s, ~79), mostrá un aviso grande "¡Tu {trago} está listo! Retiralo en la barra" y hacé vibrar el celular
(`navigator.vibrate?.(…)`, si existe). **No cambies los textos de la web.** Sin WhatsApp ni mensajes automáticos.

## Bloque 6 — El post-fiesta pide permiso, no sólo sesión
`src/app/actions/post-event-intelligence.ts`: `createPostEventPackage` (~108) y `generateAiPostEventMaterial` (~180)
piden sólo `requireAppSession()`. Con el perfil `personal` (sin permisos) se escriben memorias de la IA, se le manda un
aviso a administración sobre cualquier fiesta y se gasta IA. Las dos pasan a
`await requirePermisoAlguno(PERMISOS.CRM, PERMISOS.ORGANIZACION)` (`src/lib/auth/require-session.ts`,
`src/lib/auth/perfiles.ts`). En la de IA, respetá la forma de respuesta que ya tiene si falla el permiso. La prueba
incluye el caso "personal" (pregunta 37): no deja nada guardado ni avisa.

## Barrido en toda la app
- **Pregunta 263** (algo que se manda afuera y se marca después de mandarlo, sin reservar antes): buscá
  `await send` / `await post…Reply` / `sendWhatsApp` seguidos de marcar enviado en el mismo objeto leído antes, en
  `src/lib/social-media/`, `src/lib/presencia-digital/` y `src/lib/whatsapp/`. Listalos en la propuesta; los que
  manden a clientes, arreglalos con la misma reserva del bloque 1.
- **Pregunta 261** (respaldo que escribe la lista entera cuando el guardado de uno devuelve `null`): buscá
  `if (!saved)` / `if (!guardado)` seguidos de `writeData(` en `src/`. Cada uno: si `null` es "ya no existe", no se escribe.
- **Pregunta 262** (respaldo que repite lo que la operación quizás ya hizo): buscá `catch` seguidos de un camino de
  respaldo que descuente o cobre en `src/app/actions/`. Lo de plata y stock: listalo, lo revisa Claude.
- Fechas con `toISOString().slice(0, 10)` para "hoy": ya es pregunta del método; buscalas en `src/components/settings/`.

## Qué tiene que comprobar cada prueba
- `src/__tests__/dos-sincronizaciones-no-responden-dos-veces.test.ts`: dos `syncCommentsFromNetworks` a la vez sobre el
  mismo comentario con palabra clave → `sendPrivateReplyToMetaComment` se llama **una** vez (base de mentira que
  devuelve copias, error 11).
- `src/__tests__/el-posteo-borrado-no-resucita.test.ts`: con `mutarPosteo` devolviendo `null`, no se llama `writeData`.
- `src/__tests__/el-respaldo-de-la-barra-no-descuenta-dos-veces.test.ts`: la operación guarda y después tira error →
  `descontarStock` no se llama y se devuelve el pedido guardado.
- `src/__tests__/el-post-fiesta-pide-permiso.test.ts`: con sesión de perfil `personal`, las dos acciones fallan y no
  se llama `saveAgentLearning` ni el aviso.
- `tests/e2e/el-trago-listo-avisa.spec.ts`: el pedido pasa a `listo` → aparece "está listo" en pantalla.

```comprobar
usa: privadoReservadoAt en src/lib/social-media/comments-backfill.ts
no-usa: posts[postIndex] = updatedPost en src/lib/presencia-digital/publicador.ts
usa: el pedido ya estaba guardado en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: hoyEnUruguay en src/components/settings/panels/promos.tsx
usa: está listo en src/app/invitacion/[fiestaId]/invitado/[guestId]/MiniQuiosco.tsx
prueba: src/__tests__/dos-sincronizaciones-no-responden-dos-veces.test.ts
prueba: src/__tests__/el-posteo-borrado-no-resucita.test.ts
prueba: src/__tests__/el-respaldo-de-la-barra-no-descuenta-dos-veces.test.ts
prueba: tests/e2e/el-trago-listo-avisa.spec.ts
usa: requirePermisoAlguno en src/app/actions/post-event-intelligence.ts
prueba: src/__tests__/el-post-fiesta-pide-permiso.test.ts
```

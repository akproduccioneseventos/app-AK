# Orden 428 — Robot, vuelta 65 (4/12/2026): la publicación que falla a medias, el estilo que no se apaga, el trago que se pierde, el cierre sin contar, la pantalla gigante, el recontacto doble, los programados sin leer, la analítica de la secretaria y el resumen de cobros del portal

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 427** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 3, 6,
8 y 9 son comida, mensajes para afuera, permisos y plata: los revisa Claude línea por línea.

## Bloque 1 — Una publicación que sale en una red y falla en otra lo dice, y la que falló queda pendiente
`src/lib/presencia-digital/publicador.ts` (~514-530): si al menos una red sale bien, guarda `status: 'Publicado'` con
`lastError: undefined` aunque `failedPlatforms` tenga redes, y la búsqueda de lo que falta publicar (~95) saltea todo lo
"Publicado": Facebook no sale nunca. La pantalla (`src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx`
~727-736) dice "¡Publicación enviada con éxito!" y nadie lee `failedPlatforms`; `publicarPosteoAhoraAction`
(`src/app/actions/social-media.ts` ~60-72) tampoco.
- Con fallas parciales, el posteo guarda `redesPendientes` (las que fallaron) y `lastError` con el motivo; la búsqueda de
  pendientes vuelve a intentar sólo esas redes (función `redesQueFallaron`). La pantalla y la acción dicen "Publicado en
  Instagram. Facebook falló: <motivo>, se reintenta solo".

## Bloque 2 — El estilo de fotos se apaga si dice que se apaga, y "cálido" no se pierde
`guardarEstiloFotosAK` (`src/app/actions/estilo-fotos.ts` ~110-125) guarda `activo`, pero `obtenerEstiloFotosAK` (~135-140)
pasa por `extraerSoloValoresNumericos` (~67) y lo descarta: con `"activo": false` el estilo sigue en la fotocabina, y la
pantalla dice que "ya rige" (`src/components/settings/panels/estilo-fotos.tsx` ~158-161). Tampoco copia `calido`
(`src/lib/entretenimiento/estilo-ak.ts` ~32 y ~211).
- `obtenerEstiloFotosAK` devuelve `null` si `activo === false` (función `estiloApagado`), y `extraerSoloValoresNumericos`
  copia `calido` cuando es booleano.

## Bloque 3 — Cambiar un trago después de un corte no deja al invitado sin trago
`MiniQuiosco.tsx` (`src/app/invitacion/[fiestaId]/invitado/[guestId]/MiniQuiosco.tsx` ~90-93) reusa
`currentClientRequestIdRef` hasta un éxito; no lo limpia al elegir otro trago ni al tocar "Cambiar trago". El servidor
(`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~844-853) devuelve el pedido `bar_<id>` que ya existe **sin mirar el
trago**, y `changeBarDrinkOrder` (~1226-1239) después cancela el viejo: el invitado queda con cero tragos y el cartel
"Pedido registrado".
- Servidor: si el pedido con ese id existe y tiene otro `drinkId` o `version`, se rechaza con "Ese pedido ya se hizo con otro
  trago; recargá" (función `mismoPedidoDeVerdad`); `changeBarDrinkOrder` no cancela el viejo si el nuevo no se creó.
- Pantalla: el id se limpia al cambiar el trago elegido y al abrir "Cambiar trago" (función `limpiarIdDelPedido`).

## Bloque 4 — El cierre de la barra del barman arranca vacío
`src/app/evento/barra/[fiestaId]/barman/page.tsx` (~241-245) carga el conteo con lo que dice el sistema
(`inicialConteo[f.insumoId] = f.enSistema`) y confirmar sin contar guarda "contado = sistema" con diferencia cero; el control
de `guardarCierreDeBarra` (~1562, "Anotá lo que contaste…") nunca salta. `src/components/barra/CierreDeBarra.tsx` (~115) ya
arranca vacío: hacé lo mismo (el valor del sistema se muestra al lado, como referencia).

## Bloque 5 — La lista de la pantalla gigante no borra lo que agregó otro
`saveScreenPlaylist` (`src/app/actions/fiesta/screen-playlist.actions.ts` ~14-22) y `saveSocialScreenConfig`
(`src/app/actions/fiesta/social-screen.actions.ts` ~14-21) leen la fiesta y la guardan con la lista entera que abrió el panel
(`src/components/screen/ScreenPlaylistAdmin.tsx` ~66-75, `src/components/screen/SocialScreenConfigPanel.tsx` ~34-50):
si otro agregó un ítem mientras tanto, desaparece. Guardá dentro de `actualizarFiesta`, juntando por `id` lo guardado con lo
que manda el panel y sacando sólo lo que el panel borró (función `juntarListaDePantalla`). Las dos acciones piden además el
permiso de la noche (`requireEventPermission` con NOCHE u ORGANIZACION, como el resto de la pantalla).

## Bloque 6 — Un recontacto con envío incierto no se vuelve a mandar
`src/lib/marketing/recontacto-automatico.ts` (~116-122) anota sólo `detalle.success`; `processUnbookedLeadsRemarketing`
(`src/lib/marketing/whatsapp-remarketing.ts` ~122-130) ignora `res.delivery`, y Meta devuelve `delivery: 'uncertain'` cuando
tarda o contesta 5xx (`src/lib/whatsapp/meta-sender.ts` ~72 y ~84): el mensaje pudo salir, y a las 6 horas
(`src/lib/marketing-automation.ts` ~27) se le manda otra vez.
- El detalle lleva `delivery`; los inciertos se anotan como enviados con `recontactoIncierto: true` y no se reeligen
  (función `envioIncierto`). Un `not_sent` claro sí se reintenta.

## Bloque 7 — Con la lista de publicaciones sin leer, la tarea no dice "al día"
`procesarPosteosProgramados` (`src/lib/presencia-digital/publicador.ts` ~853-937) lee con `readData(POSTS_FILE, [])` y no
mira `esLecturaFallida`: con la base caída da `ok: true` y la ruta (`src/app/api/cron/publicar-programados/route.ts` ~37-47)
marca la corrida. Si la lectura falló, `ok: false` con el motivo y no se marca.

## Bloque 8 — La analítica no le muestra sueldos ni ganancias a la secretaria
`getAnalyticsData` (`src/app/actions/analytics.ts` ~100) pide CONTABILIDAD o CRM y devuelve `staffEfficiency` con
`totalSalario` (~385-411, ~427), `eventTypeProfitability` con costos y márgenes (~425) y `margenBrutoPromedio` (~255). La
secretaria tiene CONTABILIDAD y no ve sueldos ni ganancias (`src/lib/auth/perfiles.ts` ~59-60). Sin `PERMISOS.GANANCIAS`,
esos tres campos salen vacíos (función `sinGananciasNiSueldos`); el panel (`src/components/panels/analytics.tsx`) esconde
esas tarjetas si vienen vacías.

## Bloque 9 — El portal del cliente muestra su resumen de cobros
`getFiestaForPortalSession` (`src/app/actions/fiesta/portal.actions.ts` ~374-388, y lo mismo ~699-705) llama
`getPresupuestoById(fiesta.presupuestoId)` sin token; con la sesión del portal, `getPresupuestoById`
(`src/app/actions/presupuestos.ts` ~191-195) devuelve `null` y `resumenPresupuesto` nunca se arma. Después de
`verifyPortalSession`, leé el presupuesto de esa fiesta por dentro (sin pasar por la acción pública) y armá sólo
total, pagado, saldo y porcentaje (función `resumenDelPresupuestoDelPortal`).

## Barrido en toda la app
- **Pregunta 396** (un resultado parcial anunciado como éxito completo): buscá en `src/lib/` y `src/app/actions/` los
  resultados con `failed*`/`fallidas` que devuelven `success: true` y si alguna pantalla los lee.
- **Pregunta 397** (un ajuste que se guarda y ningún lector mira): buscá en `src/app/actions/` los campos que se guardan y la
  función de lectura descarta.
- **Pregunta 398** (un número de reintento que devuelve lo anterior aunque el pedido sea otro): buscá `clientRequestId` y
  `idempotencyKey` en `src/app/actions/` y mirá si comparan el contenido. Comida: listalo, lo revisa Claude.
- **Pregunta 399** (un conteo que arranca con lo que dice el sistema): buscá `= f.enSistema` y precargas parecidas en
  formularios de inventario.
- **Pregunta 400** (un envío "incierto" tratado como no enviado y reintentado): buscá `delivery` y `uncertain` en
  `src/lib/` y los que sólo miran `success`. Mensajes: listalo, lo revisa Claude.
- **Pregunta 401** (un informe que mezcla lo que ve un perfil con lo del dueño): buscá en `src/app/actions/` las lecturas con
  `requirePermisoAlguno(PERMISOS.CONTABILIDAD` que devuelven sueldos, costos o márgenes. Permisos: lo revisa Claude.
- **Pregunta 402** (una lectura interna que pasa por la acción pública sin la llave del que pregunta): buscá
  `getPresupuestoById(` en `src/app/actions/` dentro de funciones del portal.
- **Pregunta 392**, caso nuevo: la pantalla gigante del bloque 5. **Pregunta 331**, caso nuevo: el bloque 7.

## Qué tiene que comprobar cada prueba
- `src/__tests__/publicar-a-medias-lo-dice.test.ts`: Instagram sale, Facebook falla → el posteo queda con
  `redesPendientes: ['Facebook']`, y la siguiente pasada sólo intenta Facebook.
- `src/__tests__/el-estilo-se-apaga.test.ts`: `{ activo: false }` → `obtenerEstiloFotosAK` da `null`; `{ calido: true }` →
  vuelve `calido: true`.
- `src/__tests__/cambiar-trago-tras-un-corte.test.ts`: pedido Gin guardado con id X; cambiar a Fernet con id X → queda
  exactamente un pedido, o el cambio se rechaza y el Gin sigue vivo. Nunca cero.
- `src/__tests__/la-pantalla-gigante-no-borra.test.ts`: base que devuelve copias; A y B abren la lista, B agrega el ítem 4,
  A cambia el título del 2 → quedan el 4 y el título nuevo.
- `src/__tests__/recontacto-incierto-no-repite.test.ts`: Meta da `uncertain` → dos corridas a 6 horas mandan un solo
  mensaje; con `not_sent` se reintenta.
- `src/__tests__/la-analitica-de-la-secretaria.test.ts`: sesión de secretaria → `staffEfficiency` vacío y sin márgenes; dueño
  → con datos.
- `src/__tests__/el-portal-muestra-sus-cobros.test.ts`: sesión del portal → `resumenPresupuesto` con total y saldo.

```comprobar
usa: redesQueFallaron en src/lib/presencia-digital/publicador.ts
usa: redesPendientes en src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx
usa: redesQueFallaron en src/app/actions/social-media.ts
usa: estiloApagado en src/app/actions/estilo-fotos.ts
usa: mismoPedidoDeVerdad en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: limpiarIdDelPedido en src/app/invitacion/[fiestaId]/invitado/[guestId]/MiniQuiosco.tsx
no-usa: inicialConteo[f.insumoId] = f.enSistema; en src/app/evento/barra/[fiestaId]/barman/page.tsx
usa: juntarListaDePantalla en src/app/actions/fiesta/screen-playlist.actions.ts
usa: juntarListaDePantalla en src/app/actions/fiesta/social-screen.actions.ts
usa: envioIncierto en src/lib/marketing/recontacto-automatico.ts
usa: envioIncierto en src/lib/marketing/whatsapp-remarketing.ts
usa: esLecturaFallida en src/lib/presencia-digital/publicador.ts
usa: sinGananciasNiSueldos en src/app/actions/analytics.ts
usa: resumenDelPresupuestoDelPortal en src/app/actions/fiesta/portal.actions.ts
prueba: src/__tests__/publicar-a-medias-lo-dice.test.ts
prueba: src/__tests__/el-estilo-se-apaga.test.ts
prueba: src/__tests__/cambiar-trago-tras-un-corte.test.ts
prueba: src/__tests__/la-pantalla-gigante-no-borra.test.ts
prueba: src/__tests__/recontacto-incierto-no-repite.test.ts
prueba: src/__tests__/la-analitica-de-la-secretaria.test.ts
prueba: src/__tests__/el-portal-muestra-sus-cobros.test.ts
```

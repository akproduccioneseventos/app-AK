# Orden 392 — Robot, vuelta 30 (3/12/2026): cierre de barra, publicar con éxito falso, avisos al dueño sin tope

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 391** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1
y 2 tocan stock de la barra: los revisa Claude línea por línea.

## Bloque 1 — El cierre de barra manda sólo lo que el barman contó
`src/app/evento/barra/[fiestaId]/barman/page.tsx` (~241-245) precarga el "contado" de **todas** las botellas con el
stock al abrir el cierre, y (~258) manda todo a `guardarCierreDeBarra`. El servidor
(`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~1558-1565) relee el stock fresco y ajusta
`contado − en sistema` (`ajustesAlConteo`, `src/lib/barra/cierre-de-barra.ts` ~69-73): una botella que no se contó y se
pidió mientras el cierre estaba abierto suma botellas que no existen.
- El campo arranca vacío (con el número del sistema como texto de ayuda) y el panel manda **sólo** las filas que el
  barman escribió. El servidor ignora las que no llegan.

## Bloque 2 — Cambiar de trago no cancela un pedido que ya pasó a preparación
`changeBarDrinkOrder` (~1187 mira `status !== 'nuevo'` al principio; ~1239 cancela con
`updateBarDrinkOrderStatusInternal(..., 'cancelado')` sin volver a mirar). Si el barman lo pasó a "preparando" en el
medio, se cancela igual y se reponen sus botellas. La cancelación de un cambio exige `status === 'nuevo'` adentro de la
misma transacción; si ya no lo está, se cancela el pedido **nuevo** y se avisa "Tu pedido anterior ya se está
preparando".

## Bloque 3 — "Publicación enviada" sólo si salió
`src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx` (~728-741) arma "¡Publicación enviada con
éxito!" sin mirar `res.readyForManualCopy` ni `res.failedPlatforms`, y la pantalla (~966) no muestra `details`.
- Si `readyForManualCopy`: "Quedó lista para copiar: ninguna red la publicó" con el motivo (por ejemplo, "Instagram
  necesita una imagen").
- Si hay `failedPlatforms`: el aviso nombra cada red que falló y por qué, además de las que salieron.
- `src/lib/presencia-digital/publicador.ts`: en la rama de Instagram sin imagen (~276-282) y Pinterest sin tablero o
  imagen (~371-377), el motivo se guarda en `lastError` del posteo. Con éxito parcial (~514-522), el posteo queda
  "Publicado" pero con `redesQueFallaron` guardado para poder reintentar esas.

## Bloque 4 — Los avisos al dueño respetan su tope y no se cuentan si no salieron
- `src/lib/asistente/avisar-al-duenio.ts` (~231-238): el push al celular no tiene tope diario. Que cuente contra el
  mismo tope de 3 que usa la ruta (función `quedanPushHoy`) (`src/app/api/cron/asistente-proactivo/route.ts` ~333).
- `route.ts` (~337-354): el cupo se reserva antes de mandar y el resultado de `sendPushNotificationToAll` se descarta
  (`src/lib/firebase/server-messaging.ts` ~161 devuelve `{ success: false }` sin tirar). Si no salió: se devuelve el
  cupo y se suma a `fallos`, así la corrida no queda en verde (~370).
- El generador de contenido del motor de agentes (`src/lib/agentes/motor-agentes.ts` ~462-464): lee `social-posts.json`
  y `scheduled-messages.json` sin mirar `esLecturaFallida`; con la lectura fallida duplica borradores y gasta IA, y la
  corrida dice "éxito" (~590). Si alguna lectura falló, no genera y anota "No se pudieron leer las publicaciones" (como los otros agentes, ~154, ~214).
  Y al agregar (~576), no agrega un id que ya esté.

## Bloque 5 — Dos chicos
- `src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx` (~562-575): el "próximo pago sugerido" se arma con
  `Date.now() + 15 días` y se pasa por `toISOString()`: entre las 21 y las 24 dice un día de más. Armalo con
  `hoyEnUruguay()` + 15 días como "AAAA-MM-DD" en una función `pagoSugeridoEnUruguay`.
- `src/app/post-fiesta/[fiestaId]/page.tsx` (~281): el botón de bajar el audio tiene `h-7 w-7` (28 px). Sacá esa
  clase para que quede el `size="icon"` (44 px).

## Barrido en toda la app
- **Pregunta 280** (un formulario que precarga un valor que el servidor después toma como dato de la persona): buscá
  en `src/app/evento/` y `src/components/` los `useState`/`set…` que llenan un conteo, monto o cantidad con el valor
  del sistema y lo mandan entero al guardar. Listalos.
- **Pregunta 247** (envío con respuesta "no sé si llegó" anotado como enviado), casos nuevos: los push del asistente.
  Buscá `await sendPushNotificationToAll(` cuyo resultado no se mira.
- **Pregunta 258** (lectura fallida tomada como vacía), caso nuevo: el generador de contenido.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-cierre-manda-solo-lo-contado.test.ts`: con dos botellas y sólo una contada, el ajuste toca una;
  la otra queda como estaba aunque haya bajado en el medio.
- `src/__tests__/cambiar-de-trago-respeta-la-preparacion.test.ts`: el pedido viejo pasa a "preparando" antes de la
  cancelación → no se cancela ni se reponen botellas.
- `src/__tests__/publicar-dice-lo-que-salio.test.ts`: `readyForManualCopy` → el aviso no dice "con éxito".
- `src/__tests__/los-avisos-al-duenio-tienen-tope.test.ts`: cuatro corridas con avisos → como mucho 3 push por día; con
  el push fallado, la corrida no queda en verde.

```comprobar
no-usa: inicialConteo[f.insumoId] = f.enSistema en src/app/evento/barra/[fiestaId]/barman/page.tsx
usa: ya se está preparando en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: readyForManualCopy en src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx
usa: redesQueFallaron en src/lib/presencia-digital/publicador.ts
usa: quedanPushHoy en src/lib/asistente/avisar-al-duenio.ts
usa: No se pudieron leer las publicaciones en src/lib/agentes/motor-agentes.ts
usa: pagoSugeridoEnUruguay en src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx
no-usa: h-7 w-7 rounded-lg en src/app/post-fiesta/[fiestaId]/page.tsx
prueba: src/__tests__/el-cierre-manda-solo-lo-contado.test.ts
prueba: src/__tests__/cambiar-de-trago-respeta-la-preparacion.test.ts
prueba: src/__tests__/publicar-dice-lo-que-salio.test.ts
prueba: src/__tests__/los-avisos-al-duenio-tienen-tope.test.ts
```

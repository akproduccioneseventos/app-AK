# Orden 396 — Robot, vuelta 34 (3/12/2026): el stock de cada trago, el segundo conteo del cierre, y el enlace del proveedor

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 395** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1,
2 y 3 tocan stock de la barra y quién entra: los revisa Claude línea por línea.

## Bloque 1 — El stock de cada trago baja con cada pedido (PRIMERO)
La carta tiene un "Stock" por trago (`stockDisponible`, `src/types/fiesta.ts` ~1080; se edita en
`src/components/fiestas/panels/carta-tragos.tsx` ~542). `createBarDrinkOrder`
(`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~815, control en ~860) lo lee para decir "agotado", y el
barman (`src/app/evento/barra/[fiestaId]/barman/page.tsx` ~202) avisa "N tragos restantes", pero **nadie lo baja**:
`descontarYGuardarEnUnaOperacion` (~473) sólo descuenta botellas. Con 120 servidos, el Fernet sigue en "120 disp."
(`src/app/evento/barra/[fiestaId]/stats/page.tsx` ~172) y nunca figura agotado.
- Función `descontarTragoDeLaCarta(fresca, drinkId, cantidad)` que baja `stockDisponible` en 1 adentro de la **misma**
  escritura de la fiesta que guarda el pedido (la que llama `descontarYGuardarEnUnaOperacion`, ~909 y ~1079). Si el
  trago no tiene `stockDisponible` cargado, no se toca (sin tope).
- Al cancelar (`cancelBarDrinkOrder` ~1153 y la cancelación de `changeBarDrinkOrder`) se repone 1, en la misma
  escritura que repone las botellas.
- El control de ~860 se mira adentro de esa escritura, con la fiesta fresca: dos pedidos del último trago a la vez → uno
  sale y el otro dice "Se terminó este trago".

## Bloque 2 — Un segundo conteo del cierre no se toma como doble toque
`guardarCierreDeBarra` (~1568) arma la huella sólo con `[insumoId, ajuste]`. Ron 10 en depósito: cierre a las 10:00
contando 8 (ajuste −2, queda 8); a las 10:02 el barman corrige a 6: el sistema ve 8, ajuste −2, **la misma huella**
dentro de los 5 minutos (~1585, `VENTANA_DOBLE_TOQUE_MS` ~1638) y devuelve el cierre viejo diciendo "guardado". El depósito
queda en 8.
- La huella es `claveDelConteo(filas)`: `[insumoId, contado]` de cada fila contada. Sólo es doble toque si lo **contado**
  es igual. Con otro número se aplica el ajuste nuevo.

## Bloque 3 — El enlace del proveedor muestra lo suyo y no se frena por una sesión ajena
- `src/app/actions/accesos-personal-view.ts` (~84-85): un acceso sin persona (el fotógrafo externo, creado con
  "ninguno" en `src/components/settings/panels/accesos-personal.tsx` ~140) toma `fiesta.personalAsignado[0].checkInTimestamp`:
  ve "Llegada registrada: 19:40" del mozo Juan, y si nadie llegó, el botón da siempre "no corresponde a una persona
  asignada". Sacá esa rama; `src/app/acceso-personal/[tokenId]/page.tsx` (~276-290) muestra el bloque de llegada sólo si
  el acceso tiene `empleadoId`. La hora (~279) con `timeZone: 'America/Montevideo'`.
- `src/app/actions/accesos-personal.ts` (~96-105): con una sesión del equipo **sin** permiso para esa fiesta devuelve
  "sin-permiso" sin mirar el enlace. Si la sesión no alcanza y hay `accessToken`, se valida el enlace igual (función
  `tokenCuandoLaSesionNoAlcanza`). Lo que el enlace permite no cambia.

## Bloque 4 — El recordatorio a los que no abrieron no queda "al día" si no salió nada
`src/app/api/cron/recordar-invitacion-no-abierta/route.ts` (~22-28) marca corrida sin mirar `fallados`
(`src/lib/invitaciones/recordatorio-no-abiertas.ts` ~350, ~399, ~409). Sin WhatsApp conectado: 0 enviados, 5 fallados, y
la tarea dice "al día".
- Con `fallados > 0` y `enviados === 0` no se marca corrida y el motivo queda en `marcarFallo`.
- `revisarEnvio` (~89-90) se escribe y no lo lee nadie. Al final de la corrida, si quedó alguno marcado, una función
  `avisarLosQueHayQueRevisar` crea un aviso para el equipo ("N recordatorios no se pudieron preparar: revisalos") con
  `createNotification`. No se manda nada al invitado.

## Bloque 5 — Guardar la plantilla de Repostería avisa si falló
`src/app/(app)/empresa/menus/page.tsx` (~179-180): `if (res.success) toast(...)` sin `else`; con `success: false`
(`saveReposteriaMasterTemplate` en `src/app/actions/reposteria.actions.ts` lo devuelve) la pantalla no dice nada.
Sumá el `else` con "No se pudo guardar la plantilla de Repostería" y `res.error`.

## Barrido en toda la app
- **Pregunta 289** (un número que la pantalla usa para "agotado" o "quedan N", y nada lo descuenta): buscá campos de
  stock o cupo (`stock`, `cupo`, `disponible`, `restantes`) que se lean en `src/app/actions/` y `src/app/evento/` y no
  tengan ninguna escritura que los baje. Stock: listalo, lo revisa Claude.
- **Pregunta 290** (una huella de doble toque que no incluye lo que la persona escribió): buscá `VENTANA_DOBLE_TOQUE` y
  `JSON.stringify(` de huellas en `src/app/actions/`.
- **Pregunta 291** (el primero de una lista tomado como dato de esta persona): buscá `?.[0].` y `[0]?.` sobre listas de
  personas (`personalAsignado`, `invitados`, `contactos`).
- **Pregunta 292** (un control que corta por un camino y no prueba el otro): buscá en `src/app/actions/` y
  `src/lib/auth/` los `catch` que devuelven "sin permiso" antes de mirar un token o enlace.
- **Pregunta 293** (un botón que avisa sólo cuando sale bien): buscá `if (res.success) toast(` sin `else` en
  `src/app/(app)/` y `src/components/`.
- **Pregunta 92**, caso nuevo: el recordatorio a los que no abrieron. **Pregunta 277**, caso nuevo: `revisarEnvio`.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-stock-del-trago-baja.test.ts`: trago con stock 2, tres pedidos → los dos primeros salen, el tercero
  "Se terminó este trago"; cancelar uno vuelve a 1.
- `src/__tests__/el-segundo-conteo-del-cierre-cuenta.test.ts`: el caso del Ron → depósito 6. Mismo conteo dos veces → se
  mueve una sola vez.
- `src/__tests__/el-proveedor-ve-lo-suyo.test.ts`: acceso sin `empleadoId` con el mozo ya llegado → sin
  `checkInTimestamp`; sesión sin permiso + enlace vigente → autorizado.
- `src/__tests__/el-recordatorio-sin-envios-no-queda-al-dia.test.ts`: 5 fallados y 0 enviados → no se marca corrida.

```comprobar
usa: descontarTragoDeLaCarta en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: Se terminó este trago en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: claveDelConteo en src/app/actions/fiesta/barra-tecnologica.actions.ts
no-usa: fiesta.personalAsignado?.[0] en src/app/actions/accesos-personal-view.ts
usa: America/Montevideo en src/app/acceso-personal/[tokenId]/page.tsx
usa: tokenCuandoLaSesionNoAlcanza en src/app/actions/accesos-personal.ts
usa: fallados en src/app/api/cron/recordar-invitacion-no-abierta/route.ts
usa: avisarLosQueHayQueRevisar en src/lib/invitaciones/recordatorio-no-abiertas.ts
usa: No se pudo guardar la plantilla de Repostería en src/app/(app)/empresa/menus/page.tsx
prueba: src/__tests__/el-stock-del-trago-baja.test.ts
prueba: src/__tests__/el-segundo-conteo-del-cierre-cuenta.test.ts
prueba: src/__tests__/el-proveedor-ve-lo-suyo.test.ts
prueba: src/__tests__/el-recordatorio-sin-envios-no-queda-al-dia.test.ts
```

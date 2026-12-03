# Orden 387 — Robot, vuelta 25 (3/12/2026): cobros cargados en la tabla, la docena, el celíaco y carteles

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 386** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques
1 a 3 tocan plata y comida: los revisa Claude línea por línea; nombrá `src/__tests__/el-candado-de-la-plata.test.ts`
y no toques su lista de excepciones.

## Bloque 1 — Lo cobrado se anota por un solo camino, que llega al presupuesto
`src/app/actions/payment-plans.ts`, `savePlanDePagos` (~70-121): si en la tabla del plan
(`src/components/fiestas/panels/plan-pagos.tsx` ~336-345, "Monto pagado") se sube lo cobrado o se pasa una cuota a
pagada, se guarda en la cuota y **no** en `pagosCliente` del presupuesto: el saldo del presupuesto y del portal sigue
mostrando la deuda. Sólo `updateCuotaEstado` (~156, ~208) lo pasa al presupuesto (orden 364, pregunta 237).
- En `savePlanDePagos`, `estado`, `montoPagado`, `fechaPago` y `metodoPago` **siempre** salen de lo guardado (hoy
  sólo cuando bajan, ~95). Una cuota nueva entra sin cobro.
- En la tabla, "Monto pagado" y el estado pasan a sólo lectura, con un botón "Registrar cobro" que llama a
  `updateCuotaEstado` (el camino que ya sincroniza y manda el aviso).
- En `updateCuotaEstado` (~167-169): si ya existe `cuota_<id>` en `pagosCliente` con otro monto, se actualiza ese
  pago al monto cobrado de la cuota (adentro del mismo `mutarPresupuesto`), en vez de devolver `null`.

## Bloque 2 — La docena se redondea en docenas
`src/lib/compras/consolidar-compras.ts` (~80, ~105, ~130, ~159): la cantidad se suma en la unidad del renglón
(`unidadDeMuestra`, que para "docena" devuelve "docena"), pero el escalón de redondeo es el factor contra la unidad
suelta (12 para docena, 6 para media docena, `src/lib/compras/unidades.ts` ~32-33). Con 2 docenas y
`redondeo: 'arriba'` pide 12 docenas ($2.880 en vez de $480).
El escalón tiene que estar en la misma unidad que la suma: `factor del renglón / factor de la unidad de muestra`
(`normalizarUnidad` de las dos), en una función `escalonEnLaUnidad`. Para kg y l no cambia nada: comprobalo con la prueba de 200 g + 2 kg que ya existe.

## Bloque 3 — Confirmar con el enlace no borra la marca de celíaco
`src/app/actions/fiesta/invitados.actions.ts` (~565-566): con el enlace personal (`updatingOwnRecord`) se guarda
`isCeliac: dietary === 'Celiaco'`. El formulario (`src/app/invitacion/[fiestaId]/rsvp/page.tsx` ~101 y la carga
~412) no muestra `isCeliac`, así que si el organizador lo marcó aparte (`src/components/fiestas/panels/invitados.tsx`
~790) y el invitado confirma con "Ninguna", se borra y la cocina deja de verlo.
- La carga del formulario manda `isCeliac`, y si es `true` la restricción precargada es "Celiaco".
- En el servidor, con el enlace: `isCeliac` queda en `true` salvo que el invitado haya **cambiado** la restricción
  desde "Celiaco" a otra cosa en ese mismo envío (llamá a esa condición `dejoDeSerCeliaco`).

## Bloque 4 — "Poner al día" no dice "al día" si algo falló
`src/components/settings/panels/tareas-automaticas.tsx`, `handlePonerAlDia` (~116-126): con `ejecutadas` vacío dice
"Todas las tareas automáticas desatendidas están al día" aunque `dispararTareasVencidasDeFondo`
(`src/app/actions/tareas-automaticas.actions.ts` ~36-97) traiga `errores` o no haya corrido por permiso. Es la misma
forma que la orden 369 (bloque 2) arregló en `asistente-client.tsx`: mismo arreglo acá. Que la acción devuelva
`sinPermiso: true` cuando corta en ~46, y el cartel lo diga.

## Bloque 5 — "Todas las alertas marcadas como leídas" sólo si se marcaron todas
`src/components/panels/mi-dia--alertas.tsx` (~259-266): con una de las dos llamadas fallada dice que se marcaron todas.
Si falló una, "Se marcaron las alertas, pero no las notificaciones" (o al revés).

## Bloque 6 — "Volver al menú" del buzón se puede tocar
`src/app/evento/buzon/[fiestaId]/page.tsx` (~1457): el botón mide ~24 px. Agregá `min-h-10` (40 px) y
`data-testid="buzon-volver-al-menu"`, sin cambiar el texto ni el diseño.

## Barrido en toda la app
- **Pregunta 269** (sumar en una unidad y redondear con un escalón de otra): buscá en `src/lib/compras/`,
  `src/lib/catering/` y `src/lib/insumos/` los `Math.ceil(` que dividen por un `factor` o `granularidad` y mirá si la
  cantidad está en la misma unidad. Es comida: listalo y arreglá sólo lo de este bloque; el resto lo revisa Claude.
- **Pregunta 270** (un guardado público que pisa un campo que el formulario no mostró): buscá en
  `src/app/actions/fiesta/invitados.actions.ts`, `portal.actions.ts` y las acciones públicas de `src/app/actions/`
  los `updatingOwnRecord ?` y los objetos que escriben un campo con un valor derivado de otro (`=== 'Celiaco'`,
  `=== 'Si'`, `=== true`) sin mirar `existing`.
- **Pregunta 237** (la misma plata por dos caminos): buscá otros formularios que guarden `montoPagado`, `pagado`,
  `cobrado` o `estado: 'pagado'` sin pasar por `pagosCliente`. Listalos; los revisa Claude.
- **La forma de la orden 369 bloque 2** ("al día" con `ejecutadas` vacío): buscá `ejecutadas.length` en `src/`.

## Qué tiene que comprobar cada prueba
- `src/__tests__/lo-cobrado-se-anota-por-un-camino.test.ts`: `savePlanDePagos` con `montoPagado` subido no lo guarda;
  `updateCuotaEstado` con un `cuota_<id>` de otro monto lo actualiza.
- `src/__tests__/la-docena-se-redondea-en-docenas.test.ts`: `consolidarCompras` con 2 "docena" y `redondeo: 'arriba'`
  da 2 y $480; con 1 "media docena", 1; 200 g + 2 kg sigue igual.
- `src/__tests__/confirmar-no-borra-el-celiaco.test.ts`: invitado con `isCeliac: true` y dieta "Ninguna" confirma con
  su enlace → sigue `isCeliac: true`.
- `src/__tests__/poner-al-dia-dice-lo-que-paso.test.ts`: con `errores` → el cartel nombra la tarea y no dice "al día".

```comprobar
no-usa: pagadoDe(nueva) < pagadoDe(antes) en src/app/actions/payment-plans.ts
usa: Registrar cobro en src/components/fiestas/panels/plan-pagos.tsx
usa: escalonEnLaUnidad en src/lib/compras/consolidar-compras.ts
usa: isCeliac en src/app/invitacion/[fiestaId]/rsvp/page.tsx
usa: dejoDeSerCeliaco en src/app/actions/fiesta/invitados.actions.ts
usa: res.errores en src/components/settings/panels/tareas-automaticas.tsx
usa: sinPermiso en src/app/actions/tareas-automaticas.actions.ts
usa: pero no en src/components/panels/mi-dia--alertas.tsx
usa: buzon-volver-al-menu en src/app/evento/buzon/[fiestaId]/page.tsx
prueba: src/__tests__/lo-cobrado-se-anota-por-un-camino.test.ts
prueba: src/__tests__/la-docena-se-redondea-en-docenas.test.ts
prueba: src/__tests__/confirmar-no-borra-el-celiaco.test.ts
prueba: src/__tests__/poner-al-dia-dice-lo-que-paso.test.ts
```

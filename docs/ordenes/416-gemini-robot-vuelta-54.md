# Orden 416 — Robot, vuelta 54 (4/12/2026): borradores borrados que vuelven a salir, el total del Club que cambia, los menús con la lectura caída, la barra que cierra toda la noche y la reunión sin fecha

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 415** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 a
3 son lo que sale para afuera, plata y comida: los revisa Claude línea por línea.

## Bloque 1 — Un borrador posfiesta que el dueño borró no vuelve a nacer (PRIMERO)
`src/lib/asistente/cierre-posfiesta.ts` (~139-140) llama `generarBorradoresRedes` en **cada** pasada, para toda fiesta
pasada (está fuera del `if (!informe)`, ~113). `src/lib/presencia-digital/autogenerador-semanal.ts` (~122-125) decide si ya
existen mirando sólo los posteos que hay: si el dueño los borró (`deleteSocialPost`, `src/app/actions/social-media.ts`
~203-226, no deja rastro), los vuelve a crear, y a las 12 horas el publicador los programa
(`src/lib/presencia-digital/publicador.ts` ~756-812): la foto sale en redes aunque el dueño la borró.
- Los borradores posfiesta se generan **una sola vez por fiesta**: guardá en el informe posfiesta (o en un registro
  propio) `borradoresRedesGeneradosAt`, y `generarBorradoresRedes` no corre si ya está puesto (función
  `borradoresYaGenerados`). Si se generaron y después se borraron, no se regeneran.

## Bloque 2 — El total de un presupuesto con el Club no cambia al recalcularlo
El simulador saca el Salón Club Uruguay del descuento de la promoción (`src/lib/simulator/pricing.ts` ~290 y ~316) y
guarda ese total (`src/lib/budget/public-simulator-persistence.ts` ~344). Pero `calculateDiscountAmount`
(`src/lib/budget/financial-guardrails.ts` ~140-151, usada en ~181-182) y `cuentaDelPresupuesto`
(`src/lib/budget/recalcular-presupuesto.ts` ~18-24) aplican el porcentaje sobre **todo** el subtotal. Lo recalculan el
portal (`src/app/actions/fiesta/portal.actions.ts` ~380-381), Finanzas (`src/components/contabilidad/panels/finanzas.tsx`
~43) y **guardar** el presupuesto (`src/app/actions/presupuestos.ts` ~673-679, queda así para siempre).
- Ejemplo: Club $16.900 + catering $100.000, promoción 15%. Simulador: $101.900. Portal, Finanzas o al guardar: $99.365.
- La regla de lo que se cotizó manda: el porcentaje se aplica sobre el subtotal **sin** los ítems que el simulador excluye
  (hoy el Club, `serv_salon_club_uruguay`). Una función compartida `subtotalConDescuento(items)` que usan las tres; no se
  cambia el precio del Club ni el 15%.

## Bloque 3 — Con los menús o los insumos sin leer, comida no dice "listo"
`src/app/actions/menus-catering.ts` no mira `esLecturaFallida` en ningún lado (la orden 409, bloque 3, lo pide sólo para
borrar insumos):
- `propagateInsumoChangesToMenus` (~516-548): con `readMenusFile()` fallido no actualiza ningún menú y devuelve
  `success: true`; `saveInsumoInterno` (`src/app/actions/insumos.ts`) dice "guardado" y los menús quedan con el costo viejo.
- El ajuste de márgenes (~456-471) dice "listo" sin tocar nada, y `armarMenus` (~184-197) guarda en caché 30 segundos una
  lista vacía de una lectura fallida.
- El alta de insumos (`src/app/actions/insumos.ts` ~228-237) no ve el duplicado si `leerInsumosCrudos()` falló.
- En los tres: si la lectura falló, `{ success: false, error: 'No se pudieron leer los menús/insumos: probá de nuevo' }`,
  y `armarMenus` no guarda en caché un resultado de lectura fallida (función `menusLeidos`).

## Bloque 4 — La barra no queda cerrada toda la noche si sólo tiene hora de cierre
`getBarScheduleError` (`src/lib/barra-tecnologica.ts` ~170-176): sin hora de apertura y con cierre "02:00", a las 22:30
devuelve "La barra esta cerrada por hoy" (`nowMinutes > closingMinutes`), y lo usa el pedido del invitado
(`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~829). Si sólo hay cierre y es de madrugada (antes de las 12:00),
se toma como "abierta hasta esa hora de la mañana": cerrada sólo entre el cierre y las 12:00 (función
`soloConHoraDeCierre`).

## Bloque 5 — Agendar una reunión sin fecha pregunta la fecha
`src/app/actions/multiagent.ts` (~808-818): si la IA no trajo fecha, `startIso` es `new Date().toISOString()`, el aviso
dice "para el 2026-12-04T23:40:00.000Z" (hora de Greenwich) y al confirmar la agenda para ese instante. Sin fecha, que
conteste "¿Para qué día y hora la agendo?" y no prepare la acción; con fecha, el aviso la muestra en hora de Uruguay
(`formatUruguayDateString` o similar).

## Barrido en toda la app
- **Pregunta 357** (algo que el dueño borró y una tarea vuelve a crear, porque mira sólo lo que existe): buscá en
  `src/lib/` los "ya existe" que deciden con `existentes.filter`/`.some` sobre una lista que el usuario puede borrar, en
  tareas que corren en cada pasada.
- **Pregunta 358** (el mismo total calculado con reglas distintas en dos lugares): buscá las funciones que calculan
  descuentos y totales en `src/lib/simulator/` y `src/lib/budget/` y mirá si excluyen los mismos ítems. Plata: listalo, lo
  revisa Claude.
- **Pregunta 359** (un horario con un solo extremo cargado): buscá `openingMinutes`, `closingMinutes`, `horaInicio`,
  `horaFin` en `src/lib/` y mirá qué pasa si falta uno.
- **Pregunta 360** (una fecha que falta y se reemplaza por "ahora"): buscá `|| new Date().toISOString()` en
  `src/app/actions/` donde el valor es una fecha que eligió una persona.
- **Pregunta 331**, casos nuevos: los menús e insumos del bloque 3.

## Qué tiene que comprobar cada prueba
- `src/__tests__/los-borradores-borrados-no-vuelven.test.ts`: fiesta con los borradores ya generados y después borrados →
  la siguiente pasada no los crea.
- `src/__tests__/el-total-del-club-no-cambia.test.ts`: el ejemplo del bloque 2 → $101.900 en el simulador, en
  `calculateBudgetFinancials` y en `cuentaDelPresupuesto`.
- `src/__tests__/comida-no-dice-listo-sin-leer.test.ts`: menús con lectura fallida → `propagateInsumoChangesToMenus` da
  `success: false` y `getMenus` no queda en caché vacío.
- `src/__tests__/la-barra-con-solo-cierre.test.ts`: sin apertura, cierre 02:00, a las 22:30 → abierta; a las 03:00 →
  cerrada.

```comprobar
usa: borradoresYaGenerados en src/lib/asistente/cierre-posfiesta.ts
usa: subtotalConDescuento en src/lib/budget/financial-guardrails.ts
usa: subtotalConDescuento en src/lib/budget/recalcular-presupuesto.ts
usa: menusLeidos en src/app/actions/menus-catering.ts
usa: esLecturaFallida en src/app/actions/insumos.ts
usa: soloConHoraDeCierre en src/lib/barra-tecnologica.ts
no-usa: const startIso = datos.fecha || datos.startIso || new Date().toISOString(); en src/app/actions/multiagent.ts
prueba: src/__tests__/los-borradores-borrados-no-vuelven.test.ts
prueba: src/__tests__/el-total-del-club-no-cambia.test.ts
prueba: src/__tests__/comida-no-dice-listo-sin-leer.test.ts
prueba: src/__tests__/la-barra-con-solo-cierre.test.ts
```

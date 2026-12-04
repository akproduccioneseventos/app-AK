# Orden 415 — Robot, vuelta 53 (4/12/2026): las cuotas del contrato que nunca se actualizan, los costos que ve y cambia el operador, los cupones, la docena en la lista de compras y el panel de tareas inventado

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 414** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 a
3 son plata y permisos: los revisa Claude línea por línea.

## Bloque 1 — Las cuotas del contrato se cuentan con los pagos de verdad (PRIMERO; corrige las órdenes 404 y 405)
`fiesta.contratoDatos.planPagos.cuotas` se arman al generar el contrato con `montoAcumulado: 0` y `estado: 'pendiente'`
(`src/lib/planPagos.ts` ~140-183) y **nada los actualiza** cuando entra un pago: `recalcularEstadoCuotas`
(`src/lib/planPagos.ts` ~211, reparte los pagos confirmados entre las cuotas) no la llama nadie. Por eso:
- El portal (`src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx` ~532-546) muestra "Próximo pago: cuota de
  $100.000" de una seña que ya se pagó y se confirmó.
- La regla que pidieron las órdenes 404 y 405 (`cuotasVencidasConFalta`, con `montoAcumulado`) daría siempre la cuota
  entera como vencida. **Claude se equivocó al escribirlas**: dio por bueno un campo que nunca se carga.
- Arreglo: antes de leer cuotas, `recalcularEstadoCuotas(plan, presupuesto.pagosCliente)` (sólo para leer, no se guarda),
  en una función `cuotasConLosPagos(fiesta, pagosCliente)`. La usan el portal (próximo pago) y `cuotasVencidasConFalta`
  (órdenes 404 y 405). Si el presupuesto no se pudo leer, no se muestra "próximo pago" ni se cuentan vencidas.
- Ejemplo: seña de $100.000 pagada y confirmada, cuota 2 de $200.000 → el portal muestra la cuota 2, y el asistente no la
  cuenta como vencida.

## Bloque 2 — El operador no ve ni cambia los costos de bebidas, repostería y decoración
- **Ver:** `recortarFiestaPorPerfil` (`src/lib/fiesta/recortar-para-afuera.ts` ~153-180) saca `gestionCostos` sin
  `GANANCIAS` (~173-175) pero deja `bebidas…costoUnitario/costoTotal`, `reposteria…costoEstimado/precioSugerido` y
  `decoracion…costoUnitario/presupuestoDecoracion`. El operador (`NOCHE` y `ORGANIZACION`) los recibe, por ejemplo con
  `getEntretenimientoFiesta` (`src/app/actions/fiesta/entretenimiento.actions.ts` ~64-71). Sin `GANANCIAS`, que
  `recortarFiestaPorPerfil` use la misma `sinCostosParaAfuera` de la orden 408 (bloque 5).
- **Cambiar:** `updateBebidas` (`src/app/actions/fiesta/bebidas.actions.ts` ~8-10) y `updateReposteria`
  (`src/app/actions/fiesta/reposteria.actions.ts` ~8-9) piden sólo `ORGANIZACION` y guardan los costos que llegan; esos
  costos entran a la ganancia (`src/app/actions/fiesta/costos.actions.ts` ~118-129). Sin `GANANCIAS`, se conservan los
  costos guardados y se cambia sólo lo demás (función `conservarCostosSinPermiso`, como `reponerLoDelPerfil` con
  `gestionCostos`).

## Bloque 3 — Los cupones no se borran ni se cuentan de más con la lectura de usos caída
`src/app/actions/cupones.ts`:
- `deleteCupon` (~144-154): `readData(CUPONES_USAGE_FILE, [])`; si falla, `usos` es `[]` y se borra un cupón ya usado. Si
  `esLecturaFallida(usos)`, "No se pudo verificar si el cupón se usó: probá de nuevo" y no se borra.
- El registro de uso (~333-352) suma `usosActuales += 1` **antes** de leer los usos; con la lectura fallida no ve que ese
  presupuesto ya estaba contado y suma otro. Leé los usos primero y, si la lectura falló, no se toca nada (función
  `usosDelCuponLeidos`).

## Bloque 4 — La lista de compras suma bien docenas con unidades
`src/lib/compras/consolidar-compras.ts` (~76-104): agrupa por `claveDeConsolidado` (que ya trata "docena" y "unidad" como
lo mismo), pero cada renglón suma `enBase` en **su** unidad (`unidadDeMuestra`, ~80) dentro de un grupo que quedó en la
unidad del primero. 2 docenas + 5 unidades de huevo → "7 docenas" (84 huevos) en vez de 29. Convertí cada renglón a la
unidad del grupo antes de sumar (función `enLaUnidadDelGrupo`). La orden 387 (bloque 2) es el redondeo: no la repitas.

## Bloque 5 — El panel de tareas automáticas no inventa tareas
`src/components/settings/panels/tareas-automaticas.tsx` (~49-79): si `getEstadoTareasAutomaticas()` falla (el `.catch(()
=> [])`) o vuelve vacío, muestra una lista fija con tareas "Nunca corrió", y varias no existen (`vigilante-fiestas`,
`perseguidor-presupuestos`, `despertador-tareas`, `sincronizacion-agenda`: sólo están en este archivo). Sacá la lista fija:
si falla, "No se pudo leer el estado de las tareas: probá de nuevo".

## Bloque 6 — La clasificación de fotos con IA respeta el tope del día aunque falle la lectura
`src/lib/automatico/clasificar-galeria-ia.ts` (~44-50 y ~115): si la lectura del contador falla, `usadasHoy` es 0, se
clasifican hasta 20 fotos más con IA y se escribe el contador en 20. Si `esLecturaFallida(estadoDiario)` (o el `catch`),
no se clasifica nada y no se escribe.

## Bloque 7 — Dos chicos
- Las consultas y contratos "de hoy" de las métricas de redes (`src/lib/presencia-digital/guardado-diario.ts` ~51-52 y
  `src/app/actions/presencia-digital.ts` ~94-95) filtran con `createdAt?.startsWith(hoy)`: `hoy` es el día de Uruguay y
  `createdAt` está en Greenwich, así que una consulta de las 22:30 cae en el día siguiente. Compará por día de Uruguay
  (`hoyEnUruguay(new Date(valor)) === hoy`, función `esDeHoyEnUruguay`).
- `src/app/evento/en-vivo/[fiestaId]/organizador/page.tsx` (~272, ~324, ~378, ~415, ~424): los botones de eliminar foto,
  canción, mensaje y votación miden 28-32 px (`h-7`, `h-8`). Pasalos a `h-10` (y `w-10` los de sólo ícono).

## Barrido en toda la app
- **Pregunta 354** (un dato que se guardó una vez y nunca se recalcula, pero se usa como si estuviera al día): buscá en
  `src/lib/` y `src/app/` los campos que se crean en 0 o "pendiente" (`montoAcumulado`, `estado: 'pendiente'`,
  `usados: 0`) y mirá si alguna función los actualiza. Plata: listalo, lo revisa Claude.
- **Pregunta 355** (un recorte por perfil que saca un bloque de costos pero deja costos adentro de otros): por cada
  `delete copia.` de `src/lib/fiesta/recortar-para-afuera.ts`, buscá en `src/types/fiesta.ts` los `costo`, `precio` y
  `presupuesto` de los bloques que no se tocan. Permisos: listalo, lo revisa Claude.
- **Pregunta 356** (sumar cantidades de un grupo en la unidad de cada renglón): buscá en `src/lib/compras/` y
  `src/lib/catering/` los `+=` sobre cantidades agrupadas por una clave que normaliza la unidad.
- **Pregunta 332**, caso nuevo: los cupones. **Pregunta 333**, caso nuevo: el tope de la clasificación. **Pregunta 3**,
  caso nuevo: el panel de tareas. **Pregunta 294**, caso nuevo: las métricas de "hoy". **Pregunta 280**, caso nuevo: el
  organizador del en vivo.

## Qué tiene que comprobar cada prueba
- `src/__tests__/las-cuotas-se-cuentan-con-los-pagos.test.ts`: seña pagada y confirmada → el próximo pago es la cuota 2;
  `cuotasVencidasConFalta` no cuenta la seña.
- `src/__tests__/el-operador-no-ve-ni-toca-costos.test.ts`: perfil operador → sin `costoUnitario` en bebidas; guardar
  bebidas con otro costo no cambia el costo guardado.
- `src/__tests__/los-cupones-no-se-pierden-sin-leer.test.ts`: usos con lectura fallida → el cupón no se borra y
  `usosActuales` no sube.
- `src/__tests__/docenas-y-unidades-se-suman-bien.test.ts`: 2 docenas + 5 unidades → 29 unidades (o su equivalente en
  docenas).

```comprobar
usa: cuotasConLosPagos en src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx
usa: recalcularEstadoCuotas en src/lib/multiagent/contexto-negocio.ts
usa: sinCostosParaAfuera en src/lib/fiesta/recortar-para-afuera.ts
usa: conservarCostosSinPermiso en src/app/actions/fiesta/bebidas.actions.ts
usa: conservarCostosSinPermiso en src/app/actions/fiesta/reposteria.actions.ts
usa: usosDelCuponLeidos en src/app/actions/cupones.ts
usa: No se pudo verificar si el cupón se usó en src/app/actions/cupones.ts
usa: enLaUnidadDelGrupo en src/lib/compras/consolidar-compras.ts
no-usa: vigilante-fiestas en src/components/settings/panels/tareas-automaticas.tsx
usa: esLecturaFallida en src/lib/automatico/clasificar-galeria-ia.ts
usa: esDeHoyEnUruguay en src/lib/presencia-digital/guardado-diario.ts
no-usa: className="h-8 w-8 p-0 text-red-400 hover:text-red-300 hover:bg-red-900/30" en src/app/evento/en-vivo/[fiestaId]/organizador/page.tsx
prueba: src/__tests__/las-cuotas-se-cuentan-con-los-pagos.test.ts
prueba: src/__tests__/el-operador-no-ve-ni-toca-costos.test.ts
prueba: src/__tests__/los-cupones-no-se-pierden-sin-leer.test.ts
prueba: src/__tests__/docenas-y-unidades-se-suman-bien.test.ts
```

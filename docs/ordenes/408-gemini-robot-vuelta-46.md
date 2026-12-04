# Orden 408 — Robot, vuelta 46 (3/12/2026): el pago aprobado del portal no marca la cuota, la limpieza de 2027 con datos de ejemplo, los costos que salen para afuera, y botones chicos en las estaciones

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 407** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y
2 son plata y contratos: los revisa Claude línea por línea.

## Bloque 1 — Un pago aprobado desde el portal se descuenta de las cuotas, y no se cobra dos veces (PRIMERO)
Aprobar el aviso de pago del cliente (`src/app/actions/fiesta/portal.actions.ts` ~1104) llama a `addPagoToPresupuesto`
con la referencia `Pago verificado desde Portal VIP (<aviso>)` y **no toca** `fiesta.planDePagos`. El portal
(`src/app/portal-cliente/[id]/page.tsx` ~1037 y ~1547-1556) sigue mostrando la cuota "Pendiente", y si el equipo después
la marca pagada en el plan, `updateCuotaEstado` (`src/app/actions/payment-plans.ts` ~149 y ~167-170) sólo busca
`cuota_<id>` y agrega **otro** cobro.
- Ejemplo: $100.000 en dos cuotas de $50.000. El cliente paga la 1 por el portal y se aprueba: cobrado $50.000, la cuota
  1 sigue "Pendiente". El equipo la marca pagada: cobrado $100.000, saldo $0, con $50.000 entrados de verdad.
- Campos reales (`CuotaPlanPago`, `src/types/fiesta.ts` ~1343-1353): `monto`, `montoPagado`, `estado` (`'pendiente' |
  'pagado' | 'vencido' | 'parcial'`), `notas`.
- Arreglo, en una función `aplicarPagoDelPortalALasCuotas(plan, monto, avisoId)` (`src/lib/plan-pagos/` o donde viva la
  lógica del plan): **después** de que `addPagoToPresupuesto` dio `success`, dentro de `actualizarFiesta`, el monto se
  reparte de la cuota más vieja sin pagar a la más nueva: `montoPagado += lo que cubre`, `estado` `'pagado'` si llega a
  `monto` y `'parcial'` si no, y en cada cuota tocada `pagadoDesdeElPortal: [avisoId]` (campo nuevo opcional en
  `CuotaPlanPago`). Un reintento con el mismo `avisoId` no reparte de nuevo.
- En `updateCuotaEstado`: si la cuota tiene `pagadoDesdeElPortal`, la parte ya cubierta por el portal **no** genera
  `cuota_<id>`: sólo se cobra la diferencia entre lo que se marca y lo que ya entró por el portal. Si no hay diferencia,
  no se agrega nada y el cartel dice "Esta cuota ya se cobró desde el portal".
- No cambies cómo se aprueba ni el control de saldo de `addPagoToPresupuesto`.

## Bloque 2 — La limpieza de 2027 no arma contratos con los datos de ejemplo
`src/lib/automatico/empezar-2027.ts` (~420-422) lee `company-info.json` y las plantillas de contrato, pero
`lecturasFallidas` (~428-441) sólo mira presupuestos, fiestas, históricas, facturas y clientes. Si la empresa no se pudo
leer, `companyInfo` (~448) queda con `defaultCompanyInfo` (`src/types/settings.ts` ~321-327: "RUT Ejemplo
123456789012", "Banco X, Cuenta Y") y el contrato de cada fiesta sin firmar (~616-619) se guarda con esos datos; la
migración queda "completada" y no vuelve a correr.
- Sumá `['datos de la empresa', companyRaw]`, `['plantillas de contrato', templatesRaw]` y la plantilla única a
  `lecturasFallidas`.
- Y si `companyInfo.companyTaxId` sigue siendo el de ejemplo, no se genera el contrato: la fiesta queda sin
  `contratoServicioTexto` y en el resultado va "Contrato sin generar: faltan los datos de la empresa" (función
  `datosDeLaEmpresaReales`).

## Bloque 3 — Los botones de las estaciones se tocan con el dedo
Todos miden 36-38 px; pasalos a `min-h-10` (y `min-w-10` si son sólo ícono). No se cambia texto ni diseño.
- `src/app/evento/touchpix/[fiestaId]/page.tsx` (~2207): "← Repetir" (`py-2.5 … text-xs`).
- `src/app/evento/buzon/[fiestaId]/page.tsx` (~1255 flecha volver, ~1790 y ~1891 tacho de borrar la grabación).
- Flecha "Volver" del operador: `src/app/evento/fotocabina/[fiestaId]/page.tsx` (~1328),
  `src/app/evento/plataforma-360/[fiestaId]/page.tsx` (~988), `src/app/evento/bogue/[fiestaId]/page.tsx` (~1045),
  `src/app/evento/espejo-magico/[fiestaId]/page.tsx` (~1204), `src/app/evento/impresion/[fiestaId]/page.tsx` (~342).

## Bloque 4 — Un nombre
`src/lib/automatico/tareas-automaticas.ts` (~68): `'Asistente proactivo 24/7'` corre cada hora. Que se llame
`'Asistente proactivo (cada hora)'`. Regla del dueño: nada de "24/7".

## Bloque 5 — Lo que sale de la fiesta para afuera no lleva los costos de bebidas, repostería y decoración
`recortarFiestaParaAfuera` (`src/lib/fiesta/recortar-para-afuera.ts` ~22-91) saca `CAMPOS_DEL_EQUIPO` y
`CAMPOS_DEL_CLIENTE`, pero no los costos que viven adentro de `bebidas`, `reposteria` y `decoracion`. Quien no es del
equipo y pide la fiesta (`getFiestaActual`, `getFiestaBySlug`, `getFiestaById` en
`src/app/actions/fiesta/fiesta.actions.ts` ~257, ~724-738 y ~844) recibe `bebidas.categorias[].items[].costoUnitario`,
`reposteria.categorias[].items[].costoEstimado` y `precioSugerido`, y `decoracion.presupuestoDecoracion`
(`src/types/fiesta.ts` ~381, ~1124-1125, ~1152-1164).
- **No** saques `bebidas`, `reposteria` ni `decoracion` enteros: las pantallas del invitado (barra, menú) usan los nombres.
  Sacá sólo esos campos de costo, en una función `sinCostosParaAfuera` que llama `recortarFiestaParaAfuera`.

## Barrido en toda la app
- **Pregunta 334** (un cobro que entra por un camino y no se descuenta de lo que lo lleva por otro): buscá cada llamada a
  `addPagoToPresupuesto` en `src/app/actions/` y mirá si la misma plata vive también en `planDePagos` o en una factura y
  quién la marca. Plata: listalo, lo revisa Claude.
- **Pregunta 335** (un texto que se arma con datos que pudieron no leerse y cae en los de ejemplo): buscá
  `...defaultCompanyInfo` en `src/lib/` y `src/app/actions/` y mirá si antes se miró `esLecturaFallida`.
- **Pregunta 336** (un recorte para afuera que saca campos enteros pero no los costos que viven adentro de otro campo):
  buscá en `src/types/fiesta.ts` los `costo`, `precio` y `presupuesto` anidados y mirá si el recorte los saca. Plata: listalo,
  lo revisa Claude.
- **Pregunta 280**, casos nuevos: los botones del bloque 3.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-pago-del-portal-marca-la-cuota.test.ts`: el ejemplo del bloque 1 → tras aprobar, la cuota 1 queda
  `'pagado'` con `montoPagado` 50.000; marcarla pagada después no agrega cobro y el cobrado sigue en $50.000; el mismo
  aviso dos veces no reparte dos veces.
- `src/__tests__/la-limpieza-de-2027-no-usa-datos-de-ejemplo.test.ts`: con `company-info.json` fallando, la migración
  falla y no guarda ningún contrato; con la empresa de ejemplo, no se genera el contrato.

- `src/__tests__/para-afuera-sin-costos.test.ts`: fiesta con `{ nombre: "Gin", costoUnitario: 50000 }` en bebidas →
  `recortarFiestaParaAfuera` devuelve el Gin sin `costoUnitario`.

```comprobar
usa: aplicarPagoDelPortalALasCuotas en src/app/actions/fiesta/portal.actions.ts
usa: pagadoDesdeElPortal en src/app/actions/payment-plans.ts
usa: pagadoDesdeElPortal en src/types/fiesta.ts
usa: datos de la empresa en src/lib/automatico/empezar-2027.ts
usa: datosDeLaEmpresaReales en src/lib/automatico/empezar-2027.ts
no-usa: className="flex-1 py-2.5 bg-white/5 border border-white/10 rounded-xl text-xs font-bold text-zinc-400 hover:text-white" en src/app/evento/touchpix/[fiestaId]/page.tsx
no-usa: className="p-2.5 text-muted-foreground hover:text-destructive transition rounded-lg" en src/app/evento/buzon/[fiestaId]/page.tsx
no-usa: className="rounded-lg p-2 transition hover:bg-white/10" en src/app/evento/fotocabina/[fiestaId]/page.tsx
no-usa: className="rounded-lg p-2 transition hover:bg-white/10" en src/app/evento/plataforma-360/[fiestaId]/page.tsx
no-usa: className="rounded-lg p-2 transition hover:bg-white/10" en src/app/evento/bogue/[fiestaId]/page.tsx
no-usa: onClick={() => router.back()} className="p-2 bg-white/5 rounded-full hover:bg-white/10 transition" en src/app/evento/espejo-magico/[fiestaId]/page.tsx
no-usa: onClick={() => router.back()} className="p-2 bg-white/5 rounded-full hover:bg-white/10 transition" en src/app/evento/impresion/[fiestaId]/page.tsx
no-usa: Asistente proactivo 24/7 en src/lib/automatico/tareas-automaticas.ts
usa: sinCostosParaAfuera en src/lib/fiesta/recortar-para-afuera.ts
prueba: src/__tests__/para-afuera-sin-costos.test.ts
prueba: src/__tests__/el-pago-del-portal-marca-la-cuota.test.ts
prueba: src/__tests__/la-limpieza-de-2027-no-usa-datos-de-ejemplo.test.ts
```

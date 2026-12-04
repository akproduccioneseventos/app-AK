# Orden 414 — Robot, vuelta 52 (4/12/2026): el reporte al contador en cero con la base caída, los sueldos por persona en Analytics, la ganancia de Finanzas sin sueldos el recordatorio "agendado" que sale ya, y los costos del catálogo para el operador

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 413** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 a
3 son plata y permisos: los revisa Claude línea por línea.

## Bloque 1 — El reporte al contador no sale en cero si no se pudo leer (PRIMERO)
`getProfitAndLossData` (`src/app/actions/reportes.ts` ~154-160) lee facturas, presupuestos, fiestas, roles y gastos y no
mira `esLecturaFallida` en ninguna (no aparece en el archivo). Con la base de facturas caída, los ingresos por facturas dan
0 y devuelve `success: true`; `mandarAlContador` (~415-429) sólo mira `success` y **manda el mail** con esos números.
- Si cualquiera de las cinco lecturas trae la marca (o viene con `huboFalla`), `{ success: false, error: 'No se pudo leer
  <qué>: el reporte no se armó' }` y no se manda nada (función `lecturasDelReporte`). Si alguna de esas funciones no
  devuelve la marca, que la devuelva.
- No se toca el cálculo (eso es la orden 412, bloque 2).

## Bloque 2 — Analytics no le muestra sueldos por persona ni márgenes a quien no ve sueldos ni ganancias
`getAnalyticsData` (`src/app/actions/analytics.ts` ~99) pide `CONTABILIDAD` o `CRM`: la secretaria los tiene y recibe
`staffEfficiency` con el nombre y el sueldo más aportes de cada empleado (~387-413, se pinta en
`src/components/charts/StaffEfficiencyChart.tsx` ~97-100) y `monthlyProfitability` con márgenes (~289-291). El perfil
secretaria "no ve sueldos ni ganancias" (`src/lib/auth/perfiles.ts`).
- Sin `SUELDOS`, `staffEfficiency` va vacío; sin `GANANCIAS`, los márgenes van vacíos (función `analyticsPorPermiso`). La
  pantalla muestra "Sin permiso para ver esto" en esos gráficos. El resto de Analytics, como hoy.

## Bloque 3 — La ganancia de Finanzas cuenta los sueldos igual que la rentabilidad de la fiesta
`calcularEgresos` (`src/components/contabilidad/panels/finanzas.tsx` ~38-40) llama `calcularGananciaDeEvento(...,
fiesta.personalAsignado)` **sin los puestos**: con `eventSalary` 0 el sueldo da 0 y no suma aportes. La rentabilidad
(`src/components/fiestas/panels/gestion-costos-rentabilidad.tsx` ~221), `analytics.ts` (~162) y la comparativa sí los
pasan. Ejemplo: cobrado $20.000, proveedores $8.000, un mozo con puesto de $1.500 y 10% de aportes → rentabilidad
$10.350, Finanzas $12.000. Pasale los mismos puestos (de donde los lee la rentabilidad).

## Bloque 4 — "Recordatorio agendado" no se dice si sale ya
El asistente arma `create_reminder` sin fecha ni hora (`src/ai/flows/multiagent-flow.ts` ~161-163) y
`crearRecordatorioDesdeMultiagente` (`src/app/actions/multiagent.ts` ~659-671) crea el aviso **en el acto**, pero la
respuesta dice "¡Recordatorio agendado! 📅" (~396) y el aviso del widget "Recordatorio agendado"
(`src/components/multiagent/multiagent-widget.tsx` ~702-703). "Recordame llamar a Ana el jueves a las 18" avisa hoy y el
jueves no suena nada. Que digan "Te lo dejé como aviso ahora; todavía no puedo programarlo para una fecha".

## Bloque 5 — El operador no ve lo que cuesta cada servicio ni cada activo
- `getServiciosEmpresa` y `getServicioEmpresaById` (`src/app/actions/servicios-empresa.ts` ~28-29 y ~102-105) dejan
  pasar a `ORGANIZACION` (el operador) y devuelven `valorUnitarioEstimado` (lo que le cuesta a AK) y el proveedor; el
  propio comentario (~25-27) dice que eso no sale para cualquiera.
- `getActivosFijos` y `getActivoFijoById` (`src/app/actions/activos-fijos.ts` ~14-31) igual, con el costo de cada activo
  y el historial de mantenimiento con costos.
- Sin `INSUMOS` ni `CONTABILIDAD`, sacá esos campos como hace `sinCostosInsumo` (`src/app/actions/insumos.ts`): función
  `sinCostosDelCatalogo`. Nombres, cantidades y disponibilidad siguen viajando.

## Barrido en toda la app
- **Pregunta 351** (un reporte que se arma o se manda con datos que no se pudieron leer): buscá en `src/app/actions/`
  los reportes, resúmenes y exportaciones que leen varias listas con `Promise.all` y no miran `esLecturaFallida`. Plata:
  listalo, lo revisa Claude.
- **Pregunta 352** (una acción que deja pasar por un permiso y devuelve datos de otro): buscá `requirePermisoAlguno(`
  con dos o más permisos en `src/app/actions/` y mirá si lo que devuelve incluye sueldos o ganancias sin pedir
  `SUELDOS`/`GANANCIAS`. Permisos: listalo, lo revisa Claude.
- **Pregunta 353** (una cuenta compartida que una pantalla llama sin un dato que las demás le pasan): por cada llamada a
  `calcularGananciaDeEvento` en `src/`, mirá si pasa los puestos.
- **Pregunta 339**, caso nuevo: el recordatorio agendado. **Pregunta 352**, casos nuevos: servicios y activos.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-reporte-no-sale-en-cero.test.ts`: facturas con lectura fallida → `success: false` y no se llama a
  `mandarResumenAlContador`.
- `src/__tests__/analytics-sin-sueldos-ni-ganancias.test.ts`: perfil secretaria → `staffEfficiency` y márgenes vacíos.
- `src/__tests__/finanzas-cuenta-los-sueldos.test.ts`: el ejemplo del bloque 3 → $10.350.

```comprobar
usa: lecturasDelReporte en src/app/actions/reportes.ts
usa: analyticsPorPermiso en src/app/actions/analytics.ts
no-usa: calcularGananciaDeEvento(fiesta.gestionCostos, fiesta.pagosProveedores, pagosCliente, fiesta.personalAsignado).costoReal en src/components/contabilidad/panels/finanzas.tsx
no-usa: ¡Recordatorio agendado! en src/app/actions/multiagent.ts
no-usa: Recordatorio agendado en src/components/multiagent/multiagent-widget.tsx
usa: sinCostosDelCatalogo en src/app/actions/servicios-empresa.ts
usa: sinCostosDelCatalogo en src/app/actions/activos-fijos.ts
prueba: src/__tests__/el-reporte-no-sale-en-cero.test.ts
prueba: src/__tests__/analytics-sin-sueldos-ni-ganancias.test.ts
prueba: src/__tests__/finanzas-cuenta-los-sueldos.test.ts
```

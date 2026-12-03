# Orden 407 — Robot, vuelta 45 (3/12/2026): la liquidación de una fiesta suspendida, posteos que no salen con el panel "al día", fichas repetidas y carteles que prometen de más

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 406** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y
2 son plata: los revisa Claude línea por línea.

## Bloque 1 — La liquidación de una fiesta suspendida no muestra números de respaldo (PRIMERO)
`src/app/(app)/fiestas/nueva/page.tsx` (~385-403): `cuentaPresupuesto` arranca en `null` y, si `getPresupuestoById`
falla, queda en `null` (~397). `liquidacion` se calcula igual con `calcularLiquidacionSuspension(fiesta,
cuentaPresupuesto?.total, cuentaPresupuesto?.pagado)` y se pinta (~652): con `undefined`, `src/lib/fiesta/revisar-fiestas.ts`
usa `presupuestoEstimado` (~80, sin el ajuste anual) y sólo las cuotas del plan (~90, sin los cobros del presupuesto).
- Ejemplo: presupuesto $100.000, ajuste 15% vigente, seña de $20.000 cobrada en el presupuesto. Lo correcto: penalidad
  $34.500, "Diferencia a Cobrar $14.500". Mientras carga, o si la lectura falla, la pantalla dice $30.000 y cobrado $0.
- Si la fiesta tiene `presupuestoId`: mientras carga, "Calculando la liquidación…"; si falló, "No se pudo leer el
  presupuesto: la liquidación no se muestra" (estado `'cargando' | 'listo' | 'fallo'`, función `liquidacionLista`). El
  respaldo (`presupuestoEstimado` y cuotas) vale sólo para fiestas **sin** presupuesto. `suspenderFiestaAction` ya calcula
  bien: no se toca.

## Bloque 2 — `obtenerFiestasParaRevisarAction` pide permiso de plata
`src/app/actions/fiesta/fiesta.actions.ts` (~2111-2112) sólo pide sesión y devuelve `totalCobrado` y las cuotas vencidas
de todas las fiestas: el personal o el operador lo reciben llamándola. Ninguna pantalla la usa (sólo
`src/__tests__/mis-fiestas-en-orden.test.ts`). Cambiá `requireAppSession()` por `requirePermiso(PERMISOS.CONTABILIDAD)` y,
sin permiso, `{ success: false, error: 'Sin permiso para ver lo cobrado' }`. Mirá por qué `src/__tests__/el-candado-de-la-plata.test.ts` no la frenó y
sumá `totalCobrado` a lo que el candado reconoce como plata.

## Bloque 3 — "Publicar los posteos programados" no queda "al día" si no pudo leer los posteos
`procesarPosteosProgramados` (`src/lib/presencia-digital/publicador.ts` ~851-940) lee
`readData<SocialPost[]>(POSTS_FILE, [])` (~857); con la base lenta llega `[]` marcado, no hay vencidos y devuelve
`ok: true`. `src/lib/automatico/al-entrar-a-la-app.ts` (~121 y ~481-486) marca la tarea corrida: un posteo de las 9:00 no
sale y el panel dice "al día". Si `esLecturaFallida(posts)`, devolvé `ok: false` con "No se pudieron leer los posteos
programados" (función `posteosLeidos`) y no se marca la corrida.

## Bloque 4 — Dar de alta un empleado con la lista sin leer no crea una ficha repetida
`src/app/actions/empleados.ts` (~64): `readData<Empleado[]>(EMPLEADOS_FILE, [])`; si falla, `empleados` es `[]`, el
control de nombre repetido (~158-161) no ve a "Ana Pérez" y `createDataItem` (~199) crea otra. Si
`esLecturaFallida(empleados)`, `{ success: false, error: 'No se pudo leer el personal: probá de nuevo' }` antes de
cualquier control (función `personalLeido`). Vale también para la edición (~142-145), que hoy dice "no encontrado".

## Bloque 5 — La búsqueda web del asistente dice lo que hace y cuenta bien
`src/app/actions/multiagent.ts` (~953-972):
- El mensaje dice "Resultados encontrados y resumidos" y sólo arma un enlace de Google. Que diga "Te dejo la búsqueda
  armada en Google: <enlace>".
- El tope de 20 por día se lee con `readData` (una lectura fallida lo pone en 0) y se escribe sin turno (dos a la vez
  pasan las dos). Pasalo a `mutateGenericJsonArray` o `mutarDocumentoConTransaccion` (función `sumarBusquedaDelDia`): si
  la lectura falla, no se busca.

## Bloque 6 — Dos carteles del asistente
- `src/components/asistente/panels/acciones.tsx` (~62): "Tarea creada y aprendizaje guardado." y
  `crearTareaDesdeMultiagente` (`src/app/actions/multiagent.ts` ~600) no guarda ningún aprendizaje. Que diga "Tarea
  creada.".
- `src/app/(app)/asistente/asistente-client.tsx` (~426): "El asistente sigue vigilando 24/7." Regla del dueño: nada de
  "24/7". Que diga "Cuando aparezca algo, lo vas a ver acá.".

## Bloque 7 — Las fechas sugeridas del simulador se tocan con el dedo
`src/app/simulador-de-presupuesto/page.tsx` (~3046 y ~3378): los botones de "Te sugerimos estas fechas cercanas" tienen
`px-3 py-2 text-xs` (unos 34 px). Pasalos a `min-h-11 px-4 py-2 text-sm` en los dos lugares. No se cambia el texto ni la
lógica.

## Barrido en toda la app
- **Pregunta 329** (una pantalla de plata que muestra el cálculo de respaldo mientras carga, o si falla, el dato
  oficial): buscá en `src/app/(app)/` los `useMemo` que llaman `calcular…` con `?.total` o `?.pagado` de un estado que
  arranca en `null`. Plata: listalo, lo revisa Claude.
- **Pregunta 330** (una acción exportada sin pantalla que la llame, que devuelve plata con sólo sesión): por cada
  `export async function` de `src/app/actions/` con `requireAppSession()` que devuelva `total`, `cobrado` o `saldo`,
  contá quién la llama. Plata: listalo, lo revisa Claude.
- **Pregunta 331** (una tarea que lee con `readData` y devuelve `ok: true` con la lista vacía): buscá en `src/lib/` las
  funciones que devuelven `ok:` y leen con `readData` sin `esLecturaFallida`.
- **Pregunta 332** (un control de "ya existe" sobre una lista que pudo no leerse): buscá `.some(` con `nombre` o `email`
  después de un `readData(…, [])` en `src/app/actions/`.
- **Pregunta 333** (un tope diario leído con `readData` y escrito con `writeData`): buscá `count + 1` y `countHoy` en
  `src/app/actions/` y `src/lib/`.
- **Pregunta 323**, caso nuevo: "aprendizaje guardado". **Pregunta 280**, caso nuevo: fechas sugeridas.

## Qué tiene que comprobar cada prueba
- `src/__tests__/la-liquidacion-no-muestra-respaldo.test.ts`: con el presupuesto fallando, no aparece "Diferencia a
  Cobrar" y sí "No se pudo leer el presupuesto"; con el presupuesto, el ejemplo da $14.500.
- `src/__tests__/revisar-fiestas-pide-contabilidad.test.ts`: perfil `personal` → `success: false` sin `totalCobrado`.
- `src/__tests__/los-posteos-no-quedan-al-dia-sin-leer.test.ts`: posteos con lectura fallida → `ok: false`.
- `src/__tests__/el-alta-no-repite-fichas.test.ts`: lista fallida → no se llama a `createDataItem`.
- `src/__tests__/la-busqueda-web-cuenta-bien.test.ts`: con el tope en 20 y la lectura fallida → no se busca; el
  mensaje no dice "Resultados encontrados".

```comprobar
usa: liquidacionLista en src/app/(app)/fiestas/nueva/page.tsx
usa: No se pudo leer el presupuesto en src/app/(app)/fiestas/nueva/page.tsx
usa: Sin permiso para ver lo cobrado en src/app/actions/fiesta/fiesta.actions.ts
usa: posteosLeidos en src/lib/presencia-digital/publicador.ts
usa: personalLeido en src/app/actions/empleados.ts
usa: sumarBusquedaDelDia en src/app/actions/multiagent.ts
no-usa: Resultados encontrados y resumidos en src/app/actions/multiagent.ts
no-usa: aprendizaje guardado en src/components/asistente/panels/acciones.tsx
no-usa: vigilando 24/7 en src/app/(app)/asistente/asistente-client.tsx
no-usa: rounded-md bg-white px-3 py-2 text-xs font-bold text-amber-900 en src/app/simulador-de-presupuesto/page.tsx
prueba: src/__tests__/la-liquidacion-no-muestra-respaldo.test.ts
prueba: src/__tests__/revisar-fiestas-pide-contabilidad.test.ts
prueba: src/__tests__/los-posteos-no-quedan-al-dia-sin-leer.test.ts
prueba: src/__tests__/el-alta-no-repite-fichas.test.ts
prueba: src/__tests__/la-busqueda-web-cuenta-bien.test.ts
```

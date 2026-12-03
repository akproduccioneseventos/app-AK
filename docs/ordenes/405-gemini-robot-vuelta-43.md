# Orden 405 — Robot, vuelta 43 (3/12/2026): las cuotas vencidas leen campos que no existen, borrar sin perder la foto, y el operador de la noche

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 404** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 1 es
plata: lo revisa Claude línea por línea.

## Bloque 1 — Las cuotas vencidas se cuentan con los campos del plan (PRIMERO; corrige la orden 404, bloque 1)
`cuotasVencidas` (`src/lib/multiagent/contexto-negocio.ts` ~205-216) lee `c.monto` y `c.montoPagado`, y salta el estado
`'pagado'`. `CuotaPlanPagoContrato` (`src/types/fiesta.ts` ~1777-1787) no tiene ninguno de los dos campos: tiene
`montoMinimo`, `montoObjetivo` (cuota clave), `montoAcumulado`, y el estado cobrado es `'completada'`. `falta` da siempre 0
y **nunca** aparece una cuota vencida en el resumen de la mañana ni en "cuánto me deben".
- Ejemplo: `{ montoMinimo: 100000, montoAcumulado: 60000, estado: 'parcial', fechaVencimiento: '2026-11-20' }` el 3/12 →
  hoy no aparece; tiene que aparecer con 13 días de atraso y $40.000.
- La función compartida `cuotasVencidasConFalta` (la que pide la orden 404) usa
  `(esCuotaClave ? montoObjetivo ?? montoMinimo : montoMinimo) - montoAcumulado`, salta `'completada'`, y la usan
  `contexto-negocio.ts` y `src/ai/flows/multiagent-flow.ts`.

## Bloque 2 — Borrar una publicación o una foto: primero el registro, después el archivo
- `deleteSocialPost` de redes (`src/app/actions/social-media.ts` ~210-222) borra el archivo (`fs.unlink`) y **después**
  guarda la lista: si el guardado falla, queda la publicación con la foto rota.
- La moderación (`src/app/actions/social-gallery.ts` ~1093 y ~1115) borra del depósito (`deleteFromStorage`) antes de sacar
  el registro (~1098 y ~1119): la galería queda con una imagen rota y "Error al borrar".
- En los tres: se saca el registro primero y el archivo se borra sólo si eso salió bien (función `borrarArchivoDespues`).
- `eliminarCarasDePostEnIndice` (~1936-1944): si no pudo sacar las caras del índice sólo anota y la acción dice "borrada".
  Que devuelva el resultado, y si falló, la acción devuelve `success: false` con "Se borró la foto pero no las caras: probá de
  nuevo" (son datos de la cara del invitado).

## Bloque 3 — El Operador de la Noche dice lo que mira
`src/lib/agentes/tipos.ts` (~80-85): "verifica que las estaciones de fotos y el muro interactivo estén transmitiendo sin
fallas ni colas offline trabadas", pero `ejecutarVigilanteNoche` (`src/lib/agentes/motor-agentes.ts` ~598-686) sólo mira el
cronograma, la llegada del personal y el stock de tragos. Cambiá `rol`, `descripcion` y `objetivos` a lo que hace:
"Cronograma, llegada del personal y stock de la barra en vivo". No se agrega monitoreo de estaciones.

## Bloque 4 — Recepción: "Deshacer" se toca con el dedo
`src/app/recepcion/[fiestaId]/RecepcionClient.tsx` (~236-243): "Deshacer" con `h-7 px-2 text-[11px]` (28 px) al lado de
"Ingresar" (56 px). Pasalo a `h-11 px-3 text-sm`.

## Barrido en toda la app
- **Pregunta 320** (una cuenta que lee campos que el tipo no tiene): buscá en `src/lib/` y `src/ai/` los `(c as any).` y
  `c?.` sobre cuotas, pagos y presupuestos, y compará los nombres con `src/types/`. Plata: listalo, lo revisa Claude.
- **Pregunta 321** (borrar el archivo antes que el registro): buscá `unlink(` y `deleteFromStorage(` seguidos de un guardado
  en `src/app/actions/`.
- **Pregunta 322** (un agente cuya descripción promete lo que su función no mira): por cada agente de
  `src/lib/agentes/tipos.ts`, compará `descripcion` con lo que lee su `ejecutar…` en `motor-agentes.ts`.
- **Pregunta 280**, caso nuevo: el botón de recepción.

## Qué tiene que comprobar cada prueba
- `src/__tests__/las-cuotas-vencidas-se-ven.test.ts`: el ejemplo del bloque 1 → aparece con $40.000 en el resumen y en el
  bloque del chat.
- `src/__tests__/borrar-no-deja-fotos-rotas.test.ts`: con el guardado fallando, el archivo **no** se borra.
- `src/__tests__/el-operador-de-la-noche-dice-lo-que-mira.test.ts`: la descripción no menciona estaciones ni muro.

```comprobar
no-usa: Number(c.montoPagado) en src/lib/multiagent/contexto-negocio.ts
usa: montoAcumulado en src/lib/multiagent/contexto-negocio.ts
usa: borrarArchivoDespues en src/app/actions/social-media.ts
usa: borrarArchivoDespues en src/app/actions/social-gallery.ts
usa: Se borró la foto pero no las caras en src/app/actions/social-gallery.ts
no-usa: colas offline trabadas en src/lib/agentes/tipos.ts
no-usa: h-7 px-2 text-[11px] en src/app/recepcion/[fiestaId]/RecepcionClient.tsx
prueba: src/__tests__/las-cuotas-vencidas-se-ven.test.ts
prueba: src/__tests__/borrar-no-deja-fotos-rotas.test.ts
prueba: src/__tests__/el-operador-de-la-noche-dice-lo-que-mira.test.ts
```

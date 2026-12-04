# Orden 413 — Robot, vuelta 51 (4/12/2026): el plato que cuesta $0 con latas y botellas, el pedido que redondea para abajo, el resumen que dice "todo al día" sin leer, y el testimonio que no se publica

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 412** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y
2 son comida y plata: los revisa Claude línea por línea.

## Bloque 1 — Un ingrediente en latas, botellas o cajas no cuesta $0 en el plato (PRIMERO)
`calcularCostoIngredienteEnReceta` (`src/lib/catering/unidades.ts` ~60-70): si la receta o el catálogo usan una unidad
"sin cantidad" (`caja`, `pack`, `rollo`, `bolsa`, `lata`, `botella`, `bidon`, `frasco`, `blister`, `pote`), llama a
`convertirCatering`, que con factor 0 (`src/lib/compras/unidades.ts` ~36 y ~79) devuelve `null` **aun siendo la misma
unidad**, y la función devuelve 0. Medido: `calcularCostoIngredienteEnReceta(2, 1500, 'lata', 'lata')` da 0; tiene que
dar 3000. En Menús el costo del plato y el precio sugerido salen bajos, y la lista de compras (que no convierte) pone el
precio bien: dos pantallas distintas sobre la misma lata.
- Si las dos unidades son la misma unidad sin cantidad (normalizada), el costo es `cantidad × costo unitario` (función
  `mismaUnidadSinCantidad`). Si son distintas (2 latas contra un catálogo en kg), sigue dando 0 **y** se marca el
  ingrediente "no se pudo calcular" para que la pantalla lo diga (no un $0 callado).
- Lo usan `src/app/actions/menus-catering.ts` (`calculateIngredientCost`) y `src/components/catering/MenuForm.tsx`: no los
  cambies salvo para mostrar el aviso.

## Bloque 2 — El pedido al proveedor no pide menos de lo que dice la lista
`src/lib/catering/pedido-al-proveedor.ts` (~27): `Number(cantidad.toFixed(2))` redondea al más cercano: 2,504 kg sale
"2.5 kg" y 0,254 l sale "0.25 l". La regla es comprar para arriba: `Math.ceil(cantidad * 100) / 100` (función
`redondearParaArriba`).

## Bloque 3 — El resumen de la mañana por WhatsApp no dice "todo al día" si no se pudo leer
`src/lib/asistente/resumen-manana-whatsapp.ts` (~73-75): sin pendientes escribe "1. Por hoy está todo al día." sin mirar
si el parte vino `incompleto` (`src/lib/automatico/parte-manana.ts` ~104 y ~129 ya lo marca), y la ruta
(`src/app/api/cron/asistente-proactivo/route.ts` ~178) se lo pasa igual. Si `parte.incompleto`, la línea es "No pude
revisar todo hoy: entrá a la app para ver los pendientes" y la corrida suma ese motivo a `fallos` (función
`resumenConLoQueSeLeyo`).

## Bloque 4 — "Publicar como testimonio" publica de verdad
`src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx` (~529) dice "¡Testimonio publicado en la web con
éxito!", pero `src/app/actions/comentarios-redes.ts` (~149) llama `saveTestimonial`, que lo crea con `isApproved: false`
(`src/app/actions/feedback.ts` ~153), y la portada sólo muestra los aprobados (`getTestimonials`, ~134). El que toca el
botón es el dueño eligiendo publicarlo: desde ese botón se guarda **aprobado** (parámetro `aprobadoAlGuardar: true` de
`saveTestimonial`, que por defecto sigue en `false` para el resto de los caminos).

## Barrido en toda la app
- **Pregunta 348** (una conversión de unidades que no sabe pasar una unidad a sí misma y deja el costo en 0): buscá
  en `src/lib/catering/` y `src/lib/compras/` los `=== null) return 0` después de convertir. Comida y plata: listalo, lo
  revisa Claude.
- **Pregunta 349** (lo que se pide o se compra, ¿se redondea para abajo?): buscá `toFixed(` y `Math.round(` sobre
  cantidades en `src/lib/catering/`, `src/lib/compras/` y `src/components/panels/catering--*`.
- **Pregunta 350** (un resumen que dice "todo bien" sin mirar si los datos vinieron incompletos): buscá "al día", "todo
  bien", "sin pendientes" en `src/lib/asistente/` y `src/lib/automatico/` y mirá si antes se miró `incompleto` o
  `esLecturaFallida`.
- **Pregunta 343**, casos nuevos: `prepararPropuestaFaltantePersonal` y `prepararPropuestaOperativaNoche`
  (`src/lib/asistente/propuestas-operativas.ts`) se aceptan sin acción: que aceptarlas abra la pantalla que corresponde o
  no las marque aceptadas. **Pregunta 323**, caso nuevo: el testimonio.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-plato-con-latas-no-cuesta-cero.test.ts`: `(2, 1500, 'lata', 'lata')` → 3000; `(2, 1500, 'lata',
  'kg')` → marcado "no se pudo calcular".
- `src/__tests__/el-pedido-redondea-para-arriba.test.ts`: 2,504 kg → "2.51 kg".
- `src/__tests__/el-resumen-no-dice-al-dia-sin-leer.test.ts`: parte incompleto sin pendientes → el texto no dice "todo
  al día".

```comprobar
usa: mismaUnidadSinCantidad en src/lib/catering/unidades.ts
usa: redondearParaArriba en src/lib/catering/pedido-al-proveedor.ts
usa: resumenConLoQueSeLeyo en src/lib/asistente/resumen-manana-whatsapp.ts
usa: aprobadoAlGuardar en src/app/actions/feedback.ts
usa: aprobadoAlGuardar en src/app/actions/comentarios-redes.ts
prueba: src/__tests__/el-plato-con-latas-no-cuesta-cero.test.ts
prueba: src/__tests__/el-pedido-redondea-para-arriba.test.ts
prueba: src/__tests__/el-resumen-no-dice-al-dia-sin-leer.test.ts
```

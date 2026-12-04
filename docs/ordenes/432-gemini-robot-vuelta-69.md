# Orden 432 — Robot, vuelta 69 (4/12/2026): el Video de Vida que acepta cualquier archivo, los referidos que se pisan, la receta en ml que vacía el depósito y el cierre con el consumo en cero

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 431** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 3 y 4
son stock de la barra: los revisa Claude línea por línea.

## Bloque 1 — El Video de Vida sólo acepta fotos
`saveLifeStoryVideoPhoto` (`src/app/actions/fiesta/video-vida.actions.ts` ~126-180) es pública y guarda el archivo con la
extensión de `file.name` y el tipo que manda el navegador (`file.type || 'image/jpeg'`): un `.html` o un `.svg` queda en el
almacenamiento público. Aceptá sólo `image/jpeg`, `image/png` y `image/webp` de hasta 20 MB, con la extensión elegida de una
lista fija según el tipo (función `extensionDeFotoPermitida`); lo demás, "Subí una foto JPG, PNG o WEBP".

## Bloque 2 — Agregar un referido no borra el que cargó otro
`src/components/fiestas/panels/post-evento.tsx` (~158-168) manda `referidosGenerados: [...currentReferidos, nuevo]` con la
lista leída al abrir, y `updateFiestaPostEvento` (`src/app/actions/fiesta/fiesta.actions.ts` ~1903-1909) la guarda entera:
si otro agregó uno mientras tanto, desaparece. Además, si falla no hay aviso.
- Acción nueva `agregarReferido(fiestaId, nombre)` que lo agrega dentro de `actualizarFiesta` sin repetir; la pantalla la usa
  y muestra el error si falla. `updateFiestaPostEvento` pide `requireEventPermission` con ORGANIZACION.

## Bloque 3 — Una receta en ml no descuenta botellas enteras
`aggregateRecipe` (`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~373-385) suma `ingredient.cantidad` sin mirar
`ingredient.unidad`, y la pantalla de tragos (`src/components/panels/menus--tragos.tsx` ~553-554) deja escribir cualquier
unidad. Con Gin en "Botella" (12) y una receta de 45 "ml", el pedido del barman deja el depósito en 0.
- Al armar la receta, convertí la cantidad a la unidad del insumo con la conversión de unidades que ya usa comida (ml→botella
  con el tamaño cargado del insumo, o 750 ml si no hay); si no se puede convertir, el trago no descuenta y se avisa
  "Revisá la unidad de <ingrediente>" (función `cantidadEnUnidadDelInsumo`). La pantalla ofrece la unidad del insumo (`unidadDelInsumo`) como
  primera opción.

## Bloque 4 — El cierre de la barra no muestra "Consumido: 0" cuando no pudo leer
`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~1485 (`getFirestoreOrders(fiestaId).catch(() => null)`) y lo mismo en
~678, ~1145 y ~1678: si la lectura de pedidos falla, `pedidosDeLaFiesta` (~643) sigue sólo con lo guardado en la fiesta y el
cierre muestra consumo cero sin aviso. Si la lectura falló, el cierre devuelve `lecturaIncompleta: true` y la pantalla dice
"No se pudieron leer todos los pedidos: el consumo puede estar incompleto"; `guardarCierreDeBarra` no lo guarda como
completo (función `pedidosLeidosCompletos`).

## Barrido en toda la app
- **Pregunta 417** (un archivo público que se guarda con el tipo y la extensión que manda el navegador): buscá
  `path.extname(file.name)` y `file.type ||` en `src/app/actions/` y `src/app/api/`.
- **Pregunta 418** (una unidad de texto libre que no se mira al descontar): buscá en `src/app/actions/` y `src/lib/` las
  sumas de `cantidad` de recetas que no leen `unidad`. Comida: listalo, lo revisa Claude.
- **Pregunta 392**, caso nuevo: los referidos del bloque 2. **Pregunta 331**, caso nuevo: el cierre del bloque 4.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-video-de-vida-solo-acepta-fotos.test.ts`: `text/html` y `image/svg+xml` → rechazados sin subir;
  `image/png` → sube con `.png`.
- `src/__tests__/los-referidos-no-se-pisan.test.ts`: base que devuelve copias; A y B leen `[]`, B agrega "Ana", A agrega
  "Luis" → quedan los dos.
- `src/__tests__/la-receta-en-ml-no-vacia-el-deposito.test.ts`: Gin 12 botellas, receta 45 ml → descuenta 0,06 (45/750).
- `src/__tests__/el-cierre-avisa-si-no-leyo.test.ts`: lectura de pedidos fallida → `lecturaIncompleta: true`.

```comprobar
usa: extensionDeFotoPermitida en src/app/actions/fiesta/video-vida.actions.ts
usa: agregarReferido en src/components/fiestas/panels/post-evento.tsx
usa: agregarReferido en src/app/actions/fiesta/fiesta.actions.ts
usa: cantidadEnUnidadDelInsumo en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: pedidosLeidosCompletos en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: unidadDelInsumo en src/components/panels/menus--tragos.tsx
prueba: src/__tests__/el-video-de-vida-solo-acepta-fotos.test.ts
prueba: src/__tests__/los-referidos-no-se-pisan.test.ts
prueba: src/__tests__/la-receta-en-ml-no-vacia-el-deposito.test.ts
prueba: src/__tests__/el-cierre-avisa-si-no-leyo.test.ts
```

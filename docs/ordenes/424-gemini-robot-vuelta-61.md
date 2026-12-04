# Orden 424 — Robot, vuelta 61 (4/12/2026): el stock que vuelve atrás desde un menú, los platos que se pierden entre dos, "Publicar ahora" sin permiso de la foto, el reciclado sin botón y los días de los avisos

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 423** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 a
3 son comida y lo que sale para afuera: los revisa Claude línea por línea.

## Bloque 1 — Cambiar el costo de un ingrediente desde un menú no pisa su stock (PRIMERO)
`handleIngredientBlur` (`src/components/catering/MenuForm.tsx` ~265-271) manda el insumo **entero** como estaba al abrir
el formulario (`{ ...catalogItem, valorUnitarioEstimado }`), y `saveInsumo` (`src/app/actions/insumos.ts` ~160-190) copia
todos los campos que llegan: si la barra bajó el vodka de 10 a 4 botellas (`src/components/panels/menus--tragos.tsx` ~259),
el stock vuelve a 10. Que el formulario mande sólo `{ id, valorUnitarioEstimado }` (como hace la barra con
`cantidadDisponible`); no cambies `saveInsumo`.

## Bloque 2 — Dos personas en el mismo menú no se borran los platos
`saveMenu` (`src/app/actions/menus-catering.ts` ~312-325) reemplaza la lista de platos entera con la del que guarda
(`siguiente.items = cleanItems`), que viene de la pantalla abierta (`src/components/panels/menus--catalogo.tsx` ~191, ~236,
~269; `src/components/catering/MenuForm.tsx`). Menú con [A, B]: uno agrega C y guarda; el otro, que leyó [A, B], borra B →
queda [A] y C desaparece. Mezclá por plato (función `mezclarPlatos`): con la lista que se leyó (la marca de lectura ya
viaja con el menú), los platos que el que guarda sacó se sacan, los que cambió se cambian y los que agregó otro después
se conservan.

## Bloque 3 — "Publicar ahora" mira el permiso de la foto, igual que la publicación programada
`publicarPosteoAhoraAction` (`src/app/actions/social-media.ts` ~43-49) llama `publishPostInternal`, que no mira el permiso
de promoción de la fiesta; `validarPermisoPromocionalPosteo` (`src/lib/presencia-digital/publicador.ts` ~596) sólo lo usan
el borrador (~813) y la tarea programada (~885). Una foto de una fiesta sin permiso sale con el botón y la tarea la frena.
Que `publicarPosteoAhoraAction` lo mire antes de publicar y, si no hay permiso, conteste "Esa fiesta no dio permiso para
usar sus fotos en redes" (función `permisoAntesDePublicar`).

## Bloque 4 — "Volver a publicar lo que mejor anduvo" tiene botón
`obtenerSugerenciasReciclado` y `reciclarPublicacion` (`src/lib/presencia-digital/publicador.ts` ~951 y ~1031) no los llama
nadie, y `docs/YA-RESUELTO.md` (~6132) lo da por hecho. Una acción `reciclarPublicacionAction(postId)` (con `CRM`) y, en
`src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx`, una lista corta "Para volver a publicar" con las
sugerencias y un botón por cada una que la deja programada en el mejor horario (lo que ya hace `reciclarPublicacion`).
No publica sola: queda programada como cualquier otra.

## Bloque 5 — Tres chicos
- `calcularDiasRestantes` (`src/lib/alertas/errores-humanos.ts` ~41-47) cuenta en hora de Greenwich y redondea para arriba:
  el viernes a las 8:00 de Uruguay una fiesta del sábado dice "faltan 2 días". Usá `diasHastaEnUruguay`
  (`src/lib/utils.ts` ~48).
- `src/components/public/AsistenteVirtual.tsx` (~251): los botones de respuesta rápida son `h-8` (32 px). Pasalos a `h-10`.
- El simulador (`src/app/simulador-de-presupuesto/page.tsx` ~1713) muestra "-$1.049" al quitar un servicio cuando el total
  baja $1.048: calculá la fila como la diferencia del total con y sin el servicio (función `loQueBajaAlQuitar`, usando
  `src/lib/simulator/pricing.ts`), así siempre coinciden. No cambies el descuento ni el 15%.

## Barrido en toda la app
- **Pregunta 383** (un formulario que guarda un registro entero cuando sólo cambió un campo, y pisa lo que otro cambió):
  buscá `save…({ ...` con un objeto leído al abrir la pantalla en `src/components/`. Comida y plata: listalo, lo revisa
  Claude.
- **Pregunta 384** (una lista adentro de un registro que se reemplaza entera al guardar): buscá en `src/app/actions/` los
  `.items = `, `.platos = `, `.cuotas = ` que asignan la lista que llega.
- **Pregunta 385** (dos caminos para hacer lo mismo y sólo uno mira el permiso): por cada `validar…`/`require…` de
  `src/lib/presencia-digital/`, buscá las acciones que publican sin pasar por él.
- **Pregunta 2** ("¿alguien lo llama?"), caso nuevo: el reciclado. **Pregunta 363**, caso nuevo: los días de los avisos.
  **Pregunta 280**, caso nuevo: el asistente de la web. **Pregunta 358**, caso nuevo: la fila del simulador.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-costo-desde-el-menu-no-pisa-el-stock.test.ts`: stock 10, se guarda 4, después el costo desde el menú →
  queda 4.
- `src/__tests__/dos-en-el-mismo-menu-no-pierden-platos.test.ts`: [A, B]; uno agrega C; el otro (leyó [A, B]) saca B →
  [A, C].
- `src/__tests__/publicar-ahora-mira-el-permiso.test.ts`: post de una fiesta sin permiso → `publicarPosteoAhoraAction` no
  publica.
- `src/__tests__/los-avisos-cuentan-dias-de-uruguay.test.ts`: viernes 4/12 a las 8:00 de Uruguay, fiesta el sábado → 1 día.

```comprobar
no-usa: const updatedInsumo = { ...catalogItem, valorUnitarioEstimado: parseSafeNumber(ing.costoUnitario) }; en src/components/catering/MenuForm.tsx
usa: mezclarPlatos en src/app/actions/menus-catering.ts
usa: permisoAntesDePublicar en src/app/actions/social-media.ts
usa: reciclarPublicacionAction en src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx
usa: diasHastaEnUruguay en src/lib/alertas/errores-humanos.ts
no-usa: className="h-8 text-xs" en src/components/public/AsistenteVirtual.tsx
usa: loQueBajaAlQuitar en src/app/simulador-de-presupuesto/page.tsx
prueba: src/__tests__/el-costo-desde-el-menu-no-pisa-el-stock.test.ts
prueba: src/__tests__/dos-en-el-mismo-menu-no-pierden-platos.test.ts
prueba: src/__tests__/publicar-ahora-mira-el-permiso.test.ts
prueba: src/__tests__/los-avisos-cuentan-dias-de-uruguay.test.ts
```

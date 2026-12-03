# Orden 391 — Robot, vuelta 29 (3/12/2026): las publicaciones viven en dos archivos, la multa con ajuste, y mensajes que no llegan

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 390** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 2 es
plata: lo revisa Claude línea por línea.

## Bloque 1 — Las publicaciones de redes, en un solo archivo (PRIMERO: explica el bloque 3 de la orden 385)
`src/app/actions/social-media.ts` (~18) guarda en `'social-media-posts.json'`; el publicador
(`src/lib/presencia-digital/publicador.ts` ~35), `src/app/actions/presencia-digital.ts` (~36) y
`src/app/actions/centro-de-control.ts` (~75) leen `'social-posts.json'` (el que está en `FILE_TO_COLLECTION` de
`src/lib/firebase-sync.ts` ~42 como `social_posts`). Se separaron en el commit `af2fea281` (órdenes 322 a 327). Lo que
se crea en la pantalla de redes no lo publica nadie, y lo que crea el piloto automático no aparece en el panel.
- Una constante compartida `POSTS_FILE = 'social-posts.json'` en `src/lib/presencia-digital/archivos.ts`, importada por
  los cuatro archivos. Ningún otro nombre.
- Tarea de una sola vez en `src/lib/automatico/al-entrar-a-la-app.ts` (con su marca, como las otras de una vez): pasa lo
  que haya en `social-media-posts.json` a `social-posts.json` sin duplicar ids (si el mismo id está en los dos, gana el
  de `updatedAt` más nuevo) y deja el viejo vacío. Si la lectura de cualquiera de los dos falla, no hace nada.

## Bloque 2 — La multa de una cancelación parcial no lleva el ajuste anual
`calcularEstadoDeCuenta` (`src/lib/budget/saldo-con-ajuste.ts` ~55-66) aplica el ajuste sobre `resumen.total`, multas
incluidas. `getBudgetCollectibleTotal` (`src/lib/budget/financial-guardrails.ts` ~226-252) ya las saca
(`multasYaAjustadas`), y el documento de cancelación (`src/app/actions/fiesta/portal.actions.ts` ~1979-1985) usa esa
cuenta. Resultado: el portal, el recibo y el plan muestran más que el contrato (15% de la multa de más).
`calcularEstadoDeCuenta` usa la misma separación (sacá la cuenta de `multasYaAjustadas` a una función compartida en
`financial-guardrails.ts` y llamala desde los dos lados).

## Bloque 3 — Lo que se lee para reescribir publicaciones no pisa si la lectura falló, ni lo cambiado en el medio
`src/app/actions/social-media.ts`:
- ~619 (`readData` → `unshift` → `writeData` ~739) y ~293 (sincronización de Instagram, `writeData` ~507, la dispara
  `src/lib/marketing-automation.ts` ~214): con la lectura fallida se guarda una lista de uno y se borran todas. Y la
  sincronización escribe la lista leída antes de esperar a Instagram: un posteo borrado en el medio vuelve.
- Las dos pasan a `mutateGenericJsonArray` (`src/lib/generic-json-store.ts`, tira error con la lectura fallida) y
  aplican sólo lo suyo (agregar el borrador; reemplazar las entradas `ig_sync_*`) sobre la lista de ese momento.

## Bloque 4 — Mensajes que la pantalla promete y no llegan
- Estaciones con IA: `src/app/actions/touchpix-ai.ts` (~444, ~600) y `src/app/actions/espejo-magico-ai.ts` (~175)
  comparan `error.message === "Rate limit exceeded"`, pero `src/lib/commercial/public-rate-limit.ts` (~63, ~99) tira
  "Demasiados intentos…". El invitado nunca ve "Límite de 3 intentos alcanzado para esta foto. Por favor, toma una nueva
  foto." Que `public-rate-limit.ts` tire un error con `code: 'LIMITE_DE_INTENTOS'` y las tres comparen el código.
- Promociones: "Mostrar en simulador" (`src/components/settings/panels/promos.tsx` ~429) no lo lee nadie. Enganchalo:
  `src/app/actions/promos.ts` (~29) suma `getPromosParaSimulador()` (activas, vigentes y con `mostrarEnSimulador`) y
  `src/app/simulador-de-presupuesto/page.tsx` muestra la primera como franja arriba del paso 1, con su título y
  subtítulo tal cual los cargó el dueño. Sin promo marcada, no se muestra nada (como hoy).
- Vista previa de la invitación (`src/components/invitacion/edit/AdvancedInvitationCanvas.tsx` ~69 pasa
  `onRsvpSubmit: undefined`): las plantillas muestran "¡Confirmación enviada!" igual. En vista previa
  (`isPreview`), el aviso dice "Vista previa: no se guardó nada".

## Barrido en toda la app
- **Pregunta 278** (un error que se reconoce por su texto, y el texto cambió): buscá `.message ===` y
  `.message.includes(` en `src/` y mirá que el texto exista hoy en quien lo tira. Pasá los que sirven a un `code`.
- **Pregunta 279** (el mismo dato con dos nombres de archivo): buscá en `src/` las constantes `*_FILE = '…json'` y
  listá las que nombran la misma cosa con dos archivos distintos (posteos, prospectos, comentarios, avisos). Compará
  contra `FILE_TO_COLLECTION` de `src/lib/firebase-sync.ts`.
- **Pregunta 271**, casos nuevos: los dos de `social-media.ts` del bloque 3.

## Qué tiene que comprobar cada prueba
- `src/__tests__/las-publicaciones-viven-en-un-archivo.test.ts`: todo `POSTS_FILE` de `src/` vale `'social-posts.json'`;
  un posteo creado con `saveSocialPost` lo encuentra `publishPostInternal`.
- `src/__tests__/la-multa-parcial-no-lleva-ajuste.test.ts`: el caso de 100.000, cancelación de 20.000 en 2026, evento
  2027 → `calcularEstadoDeCuenta` y `getBudgetCollectibleTotal` dan 98.000 los dos.
- `src/__tests__/la-sincronizacion-no-pisa-las-publicaciones.test.ts`: con la lectura fallida no se escribe; un posteo
  borrado en el medio sigue borrado.
- `src/__tests__/el-limite-de-intentos-dice-que-hacer.test.ts`: cuarta foto en 15 minutos → "toma una nueva foto".

```comprobar
archivo: src/lib/presencia-digital/archivos.ts
no-usa: social-media-posts.json en src/app/actions/social-media.ts
usa: presencia-digital/archivos en src/lib/presencia-digital/publicador.ts
usa: multasYaAjustadas en src/lib/budget/saldo-con-ajuste.ts
usa: mutateGenericJsonArray en src/app/actions/social-media.ts
usa: LIMITE_DE_INTENTOS en src/lib/commercial/public-rate-limit.ts
no-usa: Rate limit exceeded en src/app/actions/touchpix-ai.ts
no-usa: Rate limit exceeded en src/app/actions/espejo-magico-ai.ts
usa: getPromosParaSimulador en src/app/simulador-de-presupuesto/page.tsx
usa: Vista previa: no se guardó nada en src/components/invitacion/edit/AdvancedInvitationCanvas.tsx
prueba: src/__tests__/las-publicaciones-viven-en-un-archivo.test.ts
prueba: src/__tests__/la-multa-parcial-no-lleva-ajuste.test.ts
prueba: src/__tests__/la-sincronizacion-no-pisa-las-publicaciones.test.ts
prueba: src/__tests__/el-limite-de-intentos-dice-que-hacer.test.ts
```

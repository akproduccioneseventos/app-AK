# Orden 412 — Robot, vuelta 50 (4/12/2026): "publicar solo" que se prende con una lectura fallida, el recargo que falta en el reporte al contador, la IA de la cabina que llega tarde y textos y botones

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 411** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y
2 son lo que sale para afuera y plata: los revisa Claude línea por línea.

## Bloque 1 — Una lectura fallida no vuelve a prender "publicar solo" (PRIMERO)
- `getAjustesPublicarSolo` (`src/lib/presencia-digital/publicador.ts` ~571-581) lee con el valor por defecto
  `{ activo: true }`: si el dueño lo apagó y la lectura falla, `procesarBorradoresPublicarSolo` (~741-750) lo ve encendido
  y sigue publicando borradores.
- `src/lib/presencia-digital/autogenerador-semanal.ts` (~55-86) lee igual, no ve `anuncioAppCreado` y **escribe**
  `{ ...settings, activo: settings?.activo ?? true, … }`: deja el apagado del dueño pisado en la base.
- Arreglo: si `esLecturaFallida(guardados)`, `getAjustesPublicarSolo` devuelve `activo: false` y `lecturaFallida: true`
  (función `ajustesDePublicarSoloLeidos`): ante la duda **no se publica**. En el autogenerador, si la lectura falló no se
  escribe nada (y el borrador del anuncio queda para la próxima corrida).

## Bloque 2 — El reporte al contador cuenta el recargo de Mercado Pago igual con o sin factura
`getProfitAndLossData` (`src/app/actions/reportes.ts`):
- Cobros sólo en el presupuesto (~245-258): `roundMoney(pago.monto) - comision`. `pago.monto` es la base, sin
  `recargoFinanciero` (`src/app/actions/invoices.ts` ~483): el recargo que pagó el cliente no entra.
- Cobros con factura (~223-228): `payment.amount` ya trae el recargo (`invoices.ts` ~548-552) y se resta la comisión sólo si
  el pago de la factura la tiene; el de la factura no guarda `comisionProveedor`.
- La ganancia por fiesta (`src/lib/costos/ganancia-evento.ts` ~259-261) suma el recargo y resta la comisión: es la
  correcta.
- Ejemplo: base $10.000, recargo $1.000, comisión $440 → entra $10.560. Hoy el reporte da $9.560 sin factura y $11.000 con
  factura.
- Arreglo: una función `netoDelCobro(pago)` = monto base + `recargoFinanciero` − `comisionProveedor`, usada en los dos
  caminos. En el camino con factura, si el pago no trae la comisión, se toma del cobro del presupuesto enlazado
  (`linkedBudgetByInvoiceId`, ~223) con la misma referencia.

## Bloque 3 — El avance de la sincronización de comentarios no se pisa si la lectura falló
`getCommentsBackfillState` (`src/lib/social-media/comments-backfill.ts` ~561-562) hace `{ ...defaultState, ...guardados }`
(la marca se pierde), y la sincronización (~1336 y ~1484) guarda el estado nuevo con `writeData(STATE_FILE, newStates)`:
se borra el cursor de cada red y se vuelve a paginar todo desde el principio. Si la lectura falló, que la sincronización no
corra y devuelva "No se pudo leer el avance de la sincronización" (función `avanceLeido`).

## Bloque 4 — El tema de IA que llega tarde no aparece en la pantalla del invitado siguiente
`applyAiTheme` (`src/app/evento/touchpix/[fiestaId]/page.tsx` ~1169-1206) espera la IA y al volver hace
`setCapturedImage(watermarked)` (~1191) o el respaldo (~1204). Si en el medio el operador reinició (~1133-1136, `idle`
limpia la foto), la foto del invitado A aparece en la pantalla del invitado B. Guardá al empezar la captura que se está
procesando (como `capturaDe` de `procesarTrabajoIA`) y, al volver, si ya no es la misma, descartá el resultado (función
`sigueSiendoLaMismaCaptura`).

## Bloque 5 — Dos chicos
- `src/components/invitacion/templates/FiestaNocheTemplate.tsx` (~85): el invitado lee "Party Night". Todo en español:
  "Fiesta de noche".
- `src/components/panels/catering--lista-compras.tsx` (~670, ~687, ~705, ~803, ~837): "Copiar", "WhatsApp", "Llegó todo" y
  los dos campos de monto miden 32 px (`h-8`). Pasalos a `h-10`.

## Barrido en toda la app
- **Pregunta 346** (un interruptor que, si la lectura falla, se lee como encendido y hace algo que sale para afuera):
  buscá `readData` con `{ activo: true }`, `enabled: true` o `habilitado: true` como valor por defecto en `src/lib/` y
  `src/app/actions/`.
- **Pregunta 347** (el mismo cobro contado distinto en dos reportes): buscá en `src/app/actions/reportes.ts`,
  `src/lib/costos/` y `src/lib/reportes/` cada suma de cobros y mirá si todas usan base, recargo y comisión igual. Plata:
  listalo, lo revisa Claude.
- **Pregunta 338**, caso nuevo: el avance de los comentarios. **Pregunta 27**, caso nuevo: el tema de la cabina.
  **Pregunta 280**, caso nuevo: la lista de compras.

## Qué tiene que comprobar cada prueba
- `src/__tests__/publicar-solo-no-se-prende-solo.test.ts`: ajustes con lectura fallida → no se publica ningún borrador y
  el autogenerador no escribe el archivo de ajustes.
- `src/__tests__/el-reporte-cuenta-el-recargo-igual.test.ts`: el ejemplo del bloque 2 → $10.560 sin factura, con factura
  y en la ganancia por fiesta.
- `src/__tests__/el-tema-tardio-no-pisa-al-siguiente.test.ts`: llega `idle` mientras procesa → al volver la IA, la pantalla
  sigue vacía.

```comprobar
usa: ajustesDePublicarSoloLeidos en src/lib/presencia-digital/publicador.ts
usa: esLecturaFallida en src/lib/presencia-digital/autogenerador-semanal.ts
usa: netoDelCobro en src/app/actions/reportes.ts
usa: avanceLeido en src/lib/social-media/comments-backfill.ts
usa: sigueSiendoLaMismaCaptura en src/app/evento/touchpix/[fiestaId]/page.tsx
no-usa: Party Night en src/components/invitacion/templates/FiestaNocheTemplate.tsx
no-usa: className="h-8 rounded-xl text-xs font-bold" en src/components/panels/catering--lista-compras.tsx
prueba: src/__tests__/publicar-solo-no-se-prende-solo.test.ts
prueba: src/__tests__/el-reporte-cuenta-el-recargo-igual.test.ts
prueba: src/__tests__/el-tema-tardio-no-pisa-al-siguiente.test.ts
```

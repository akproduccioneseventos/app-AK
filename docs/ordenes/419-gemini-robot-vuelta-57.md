# Orden 419 — Robot, vuelta 57 (4/12/2026): la multa ajustada dos veces, las cuotas a medio pagar, el contrato laboral para contabilidad, el tope de la barra en el wifi del salón y la foto que "no se subió"

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 418** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 a
4 son plata y permisos: los revisa Claude línea por línea. Nombralo al candado de la plata
(`src/__tests__/el-candado-de-la-plata.test.ts`) si tocás alguna acción.

## Bloque 1 — El estado de cuenta no ajusta dos veces la multa de una cancelación (PRIMERO)
`calcularEstadoDeCuenta` (`src/lib/budget/saldo-con-ajuste.ts` ~61-67) aplica el ajuste anual sobre `resumen.total`
**con** las multas `multa_cancelacion*` adentro. `src/lib/budget/financial-guardrails.ts` (~227-235, `multasYaAjustadas`)
las saca porque ya se calcularon ajustadas al cancelar (`src/app/actions/fiesta/portal.actions.ts` ~1965).
- Ejemplo: contrato 2026, evento 2027, quedan $100.000 de servicios + multa $30.000. Contrato de cancelación: $145.000.
  Portal, recibo, plan de pagos y estado de cuenta (`PublicPortalClientExperience.tsx` ~519, `doc--recibo-pago.tsx` ~312,
  `plan-pagos.tsx` ~71, `estado-de-cuenta/page.tsx` ~122): $149.500.
- Sacá la regla de las multas a una función compartida `multasYaAjustadasDe(presupuesto)` en `financial-guardrails.ts` y
  usala en `saldo-con-ajuste.ts`: el ajuste se aplica a `total − multas` y las multas se suman sin ajustar. No cambies el
  15% ni cómo se calcula la multa.

## Bloque 2 — "Mi día" pide cobrar lo que falta de la cuota
`src/app/(app)/mi-dia/page.tsx` (~135-141): con `estado: 'parcial'` y `montoPagado: 4000` de $10.000, dice "Cobrarle …
de $10.000". Que muestre `monto − (montoPagado ?? 0)` (función `loQueFaltaDeLaCuota`, en `src/lib/planPagos.ts`).

## Bloque 3 — El resumen de después de la fiesta cuenta lo cobrado de las cuotas parciales
`src/components/fiestas/panels/post-evento.tsx` (~217): suma `monto` sólo de las cuotas `pagado`. Cuota 1 pagada $10.000 y
cuota 2 parcial con $4.000 → muestra $10.000, son $14.000. Sumá `montoPagado` (o `monto` si está `pagado` sin
`montoPagado`), con una función `cobradoDeLasCuotas` en `src/lib/planPagos.ts` que usen los bloques 2 y 3.

## Bloque 4 — El contrato laboral de un empleado pide permiso de sueldos
`src/app/api/storage/signed-url/route.ts`: los contratos de empleados se guardan en `employee-contracts/`
(`src/app/actions/empleados.ts` ~180), que no está en `SUELDOS_PREFIXES` (~20): cae en el caso general (~63) y alcanza
con `CONTABILIDAD`, que la secretaria tiene. La ruta hermana `src/app/api/employee-contracts/[filename]/route.ts` (~13)
pide `SUELDOS`. Sumá `employee-contracts/` a `SUELDOS_PREFIXES`.

## Bloque 5 — El tope de la barra no lo comparte todo el salón
`createBarDrinkOrder` (`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~817-822: 30 por minuto) y
`uploadBarMagicPhoto` (~1382-1387: 10 por minuto) cuentan por dirección de internet + fiesta: con todos en el wifi del
salón, a la foto 11 del minuto los demás reciben "Demasiados intentos". Contá por invitado cuando hay `guestId`
(`identity: \`${fiestaId}-${guestId}\``) y, sin invitado, mantené el de hoy; sumá un techo de la fiesta entera con
`ignoreClientAddress: true` (como `src/app/actions/touchpix-ai.ts` ~434-442) de 300 pedidos y 60 fotos por minuto
(función `topeDeLaBarra`).

## Bloque 6 — Una foto guardada no se anuncia como "no se pudo subir"
`uploadBarMagicPhoto` (~1432-1462): si la foto ya se subió y falla la publicación en el muro, tira error y el invitado ve
"No se pudo subir" (`src/app/invitacion/[fiestaId]/invitado/[guestId]/MiniQuiosco.tsx` ~170-172); la vuelve a mandar y
queda dos veces. Si el muro falla, devolvé `success: true` con `url` y `publicacion: 'sin_publicar'` (el cartel de ese
caso ya existe, ~162-168). En el mismo archivo, ~172: "Intenta nuevamente." → "Intentá nuevamente.".

## Barrido en toda la app
- **Pregunta 368** (una regla de plata que se aplica en una función y se olvida en la que calcula lo mismo para otra
  pantalla): buscá en `src/lib/budget/` cada `buildAnnualAdjustmentProjection(` y mirá si todas excluyen las multas.
  Plata: listalo, lo revisa Claude.
- **Pregunta 369** (cuotas que se cuentan por estado sin mirar `montoPagado`): buscá `estado === 'pagado'` y
  `estado !== 'pagado'` con `.monto` en `src/`. Plata: listalo, lo revisa Claude.
- **Pregunta 370** (un tope público por dirección de internet en una pantalla que usa todo el salón por el mismo wifi):
  buscá `enforcePublicRateLimit(` sin `ignoreClientAddress` en las acciones de invitados y estaciones.
- **Pregunta 371** (una carpeta de archivos privados que no está en ninguna lista de permisos y cae en el caso general):
  compará las carpetas de `uploadToStorage(` en `src/app/actions/` con las listas de `signed-url/route.ts`. Permisos:
  listalo, lo revisa Claude.
- **Pregunta 323**, caso nuevo: la foto de la barra.

## Qué tiene que comprobar cada prueba
- `src/__tests__/la-multa-no-se-ajusta-dos-veces.test.ts`: el ejemplo del bloque 1 → `calcularEstadoDeCuenta` da
  $145.000.
- `src/__tests__/las-cuotas-parciales-se-cuentan.test.ts`: los ejemplos de los bloques 2 y 3 → $6.000 por cobrar y
  $14.000 cobrado.
- `src/__tests__/el-contrato-laboral-pide-sueldos.test.ts`: sesión con `CONTABILIDAD` sin `SUELDOS`, path
  `employee-contracts/x.pdf` → 403.
- `src/__tests__/el-tope-de-la-barra-es-por-invitado.test.ts`: 11 fotos de 11 invitados distintos desde la misma
  dirección en un minuto → las 11 pasan.

```comprobar
usa: multasYaAjustadasDe en src/lib/budget/saldo-con-ajuste.ts
usa: multasYaAjustadasDe en src/lib/budget/financial-guardrails.ts
usa: loQueFaltaDeLaCuota en src/app/(app)/mi-dia/page.tsx
usa: cobradoDeLasCuotas en src/components/fiestas/panels/post-evento.tsx
usa: employee-contracts/ en src/app/api/storage/signed-url/route.ts
usa: topeDeLaBarra en src/app/actions/fiesta/barra-tecnologica.actions.ts
no-usa: throw new Error(socialResult.error || 'No se pudo publicar la foto de la barra en el muro.'); en src/app/actions/fiesta/barra-tecnologica.actions.ts
no-usa: description: 'Intenta nuevamente.' en src/app/invitacion/[fiestaId]/invitado/[guestId]/MiniQuiosco.tsx
prueba: src/__tests__/la-multa-no-se-ajusta-dos-veces.test.ts
prueba: src/__tests__/las-cuotas-parciales-se-cuentan.test.ts
prueba: src/__tests__/el-contrato-laboral-pide-sueldos.test.ts
prueba: src/__tests__/el-tope-de-la-barra-es-por-invitado.test.ts
```

# Orden 398 — Robot, vuelta 36 (3/12/2026): el tope de IA de las estaciones, posteos que salen dos veces, e ingreso del invitado en el celular

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 397** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 1 es
plata del dueño (el tope de gasto): lo revisa Claude línea por línea.

## Bloque 1 — Las estaciones con IA reservan el gasto antes de pedir la foto (PRIMERO)
`src/app/actions/espejo-magico-ai.ts` (~222-235) y `src/app/actions/touchpix-ai.ts` (~484-496 tema, ~651-662 cambio de
cara) leen `hayPresupuestoParaIA()` y **después** suman con `registrarConsumoIA(...)`, que no mira el tope
(`src/lib/ai/consumo-servidor.ts` ~106-122). Como `generateGeminiImage` va sin `quien`
(`src/lib/ai/gemini-image.ts` ~54, `consumoYaGestionado`), el cerebro no reserva. A una llamada del tope, dos invitados a
la vez en dos estaciones pasan los dos y el mes queda por encima del tope.
- Las tres pasan a `reservarConsumoIA(funcion)` (~133, reserva adentro de la misma transacción que lee el tope). Con
  `null` se devuelve la foto original, como hoy. Si `generateGeminiImage` falla sin procesar, `reserva.liberar()`.
- Ninguna de las tres llama más a `registrarConsumoIA`.

## Bloque 2 — Un posteo que ya salió no vuelve a salir si falla el guardado
`src/lib/presencia-digital/publicador.ts` (~524): si `mutarPosteo` **tira error** después de que Instagram lo aceptó, el
`catch` (~538) devuelve `success: false` sin marcar nada; el posteo sigue "Programado" y el cron de la hora siguiente lo
publica de nuevo. Lo mismo en ~207-210, ~444-447 y ~498-502.
- Después de que una red aceptó, guardar "Publicado" va en su propio `try`: si falla, se reintenta una vez y, si sigue
  fallando, el reclamo **no** se suelta y se crea un aviso "Se publicó en <red> pero no se pudo anotar: no lo vuelvas a
  publicar" (función `anotarPublicadoSinPerderlo`). Nunca se devuelve a "Programado".

## Bloque 3 — Una sola bienvenida por mail, y borradores sin repetir
- `src/lib/blog/suscriptores.ts` (~146 y ~165): `esNuevoParaBienvenida` se decide adentro de la transacción sólo mirando
  `bienvenidaEnviadaAt`, y el mail sale afuera (~193): dos toques seguidos mandan dos. Adentro de la transacción se
  reserva `bienvenidaReservadaAt` y sólo manda el que la reservó; si el envío falla, se borra la reserva.
- `src/app/actions/social-media.ts` (~618): "Generar borradores" toma siempre las 4 primeras fotos aprobadas y crea
  borradores nuevos aunque ya existan: dos toques dejan 8. Saltear las fotos que ya tienen un borrador de esa fiesta con
  el mismo `mediaUrl` (función `fotosSinBorrador`). Si no queda ninguna: "Ya están armados los borradores de esta
  fiesta".

## Bloque 4 — El ingreso del invitado se toca bien en el celular
`src/app/entrar/EntrarClient.tsx`: "¿No te encuentra? Entrá con el código de la fiesta" (~470-477, `py-1.5 text-xs`,
~28 px), "Tengo el QR de la invitación" (~531-535, `py-1`, ~24 px) y la X que cierra el lector (~791-793, `p-1`): los tres
con `min-h-11` (la X, `min-w-11` también), en una constante `CLASE_BOTON_SECUNDARIO_TOCABLE` que usan los dos
botones de texto. Sumá `/entrar` a la lista `FIJAS` de
`tests/e2e/celular-y-tablet-sin-cortes.spec.ts` (~22-26).

## Bloque 5 — Dos chicos
- `src/app/(app)/auditoria/page.tsx` (~154): el CSV se llama con `toISOString().slice(0, 10)`: de noche sale con la fecha
  de mañana. Usá `hoyEnUruguay()`.
- `src/app/invitacion/[fiestaId]/invitado/[guestId]/MiniQuiosco.tsx` (~168): "aparecera" → "aparecerá".

## Barrido en toda la app
- **Pregunta 299** (el tope de gasto se lee y se suma en dos pasos): buscá `hayPresupuestoParaIA()` seguido de
  `registrarConsumoIA(` en `src/app/actions/` y `src/lib/` (también `src/app/actions/fiesta/decoracion.actions.ts`
  ~541-560). Gasto: listalo, lo revisa Claude.
- **Pregunta 300** (algo que ya salió para afuera y, si falla anotarlo, se vuelve a mandar): buscá en
  `src/lib/presencia-digital/`, `src/lib/invitaciones/` y `src/lib/blog/` los envíos seguidos de un guardado sin `try`
  propio.
- **Pregunta 301** (un botón que crea lo mismo cada vez que se toca): buscá en `src/app/actions/` los `.slice(0, N)` de
  una lista que se convierten en registros nuevos sin mirar si ya están.
- **Pregunta 253**, caso nuevo: la bienvenida del blog. **Pregunta 280**, caso nuevo: el ingreso del invitado.

## Qué tiene que comprobar cada prueba
- `src/__tests__/las-estaciones-reservan-el-tope.test.ts`: tope a una llamada, dos pedidos a la vez → uno con IA y el
  otro con la foto original; el consumo no pasa el tope.
- `src/__tests__/un-posteo-publicado-no-sale-dos-veces.test.ts`: la red acepta y `mutarPosteo` tira → no vuelve a
  "Programado" y el cron siguiente no lo publica.
- `src/__tests__/una-sola-bienvenida-y-borradores-sin-repetir.test.ts`: dos suscripciones a la vez → un mail; generar dos
  veces → 4 borradores.

```comprobar
usa: reservarConsumoIA en src/app/actions/espejo-magico-ai.ts
usa: reservarConsumoIA en src/app/actions/touchpix-ai.ts
no-usa: registrarConsumoIA("espejo-magico") en src/app/actions/espejo-magico-ai.ts
no-usa: registrarConsumoIA("touchpix") en src/app/actions/touchpix-ai.ts
usa: anotarPublicadoSinPerderlo en src/lib/presencia-digital/publicador.ts
usa: bienvenidaReservadaAt en src/lib/blog/suscriptores.ts
usa: fotosSinBorrador en src/app/actions/social-media.ts
usa: CLASE_BOTON_SECUNDARIO_TOCABLE en src/app/entrar/EntrarClient.tsx
usa: '/entrar' en tests/e2e/celular-y-tablet-sin-cortes.spec.ts
no-usa: auditoria-ak-${new Date().toISOString() en src/app/(app)/auditoria/page.tsx
usa: aparecerá en el muro en src/app/invitacion/[fiestaId]/invitado/[guestId]/MiniQuiosco.tsx
prueba: src/__tests__/las-estaciones-reservan-el-tope.test.ts
prueba: src/__tests__/un-posteo-publicado-no-sale-dos-veces.test.ts
prueba: src/__tests__/una-sola-bienvenida-y-borradores-sin-repetir.test.ts
```

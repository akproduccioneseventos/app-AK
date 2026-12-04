# Orden 429 — Robot, vuelta 66 (4/12/2026): el asistente que promete "en un rato", el monto del pedido de invitados que pone el cliente y el blog apagado que figura al día

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 428** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 2 es
plata: lo revisa Claude línea por línea.

## Bloque 1 — El asistente de la web no promete un plazo
`src/app/actions/asistente-virtual.ts` (~133), en la instrucción a la IA: `decí "Te confirmo la disponibilidad exacta en un
rato, pero dejame armarte el presupuesto para esa fecha"`. Es una promesa de plazo (regla del dueño, 27/8: no se promete
un plazo de respuesta) y nadie le confirma nada al prospecto después. Cambiá la frase por una sin plazo: "La disponibilidad
de esa fecha te la confirma una persona por WhatsApp; mientras tanto te armo el presupuesto para ese día" (constante
`FRASE_FECHA_SIN_PLAZO`, usada en la instrucción).

## Bloque 2 — El monto de un pedido de más invitados lo calcula la app, no el cliente
`submitClientMenuChangeRequest` (`src/app/actions/fiesta/portal.actions.ts` ~944-971) guarda `montoAdicional` y
`nuevoTotalEstimado` tal como los manda el navegador (sólo `Math.max(0, …)`), y el panel del equipo los muestra como precio
(`src/components/fiestas/panels/portal-cliente.tsx` ~791 y ~836, `+ $…`). Con `adultosDelta: 10, montoAdicional: 0` el
equipo ve "+ $0". La aprobación recalcula bien; lo que se ve antes de aprobar no.
- En el servidor, ignorá los dos montos del cliente y calculalos con `estimateGuestIncrease`
  (`src/lib/client-portal/client-portal-summary.ts` ~209, la misma que usa la pantalla del cliente,
  `src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx` ~943) sobre el presupuesto de la fiesta leído por dentro
  (función `montoDelPedidoEnElServidor`). Si no se puede leer el presupuesto, se guarda el pedido sin monto y el panel dice
  "Monto a calcular".

## Bloque 3 — El resumen mensual del blog apagado no figura "al día"
`enviarResumenMensualBlogASuscriptores` (`src/lib/blog/suscriptores.ts` ~389-392) devuelve `success: true` con los envíos
apagados, y la ruta (`src/app/api/cron/blog-suscriptores-mensual/route.ts` ~21-23) y la entrada a la app
(`src/lib/automatico/al-entrar-a-la-app.ts` ~487-493) marcan la corrida: el panel la muestra al día sin haber mandado nada.
Devolvé `apagada: true` y que ninguno de los dos marque la corrida cuando viene `apagada` (mismo criterio que la orden 410,
bloque 5; función `tareaApagada`).

## Barrido en toda la app
- **Pregunta 403** (una instrucción a la IA que le hace prometer un plazo o algo que nadie cumple): buscá en `src/ai/` y
  `src/app/actions/` frases como "en un rato", "enseguida", "te aviso", "te confirmo" dentro de instrucciones.
- **Pregunta 404** (un importe que llega del navegador y se guarda como dato de plata): buscá en `src/app/actions/` los
  parámetros `monto*`, `total*`, `precio*` que vienen del cliente y se guardan sin recalcular. Plata: listalo, lo revisa
  Claude.
- **Pregunta 405** (una tarea apagada que devuelve éxito y se marca corrida): buscá en `src/lib/` los `return { success:
  true` que salen antes de hacer nada porque un interruptor está apagado.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-asistente-no-promete-plazo.test.ts`: la instrucción armada no contiene "en un rato".
- `src/__tests__/el-pedido-de-invitados-lo-calcula-la-app.test.ts`: pedido con `adultosDelta: 10, montoAdicional: 0` → se
  guarda el monto de `estimateGuestIncrease`, no 0.
- `src/__tests__/el-blog-apagado-no-figura-al-dia.test.ts`: envíos apagados → la ruta no llama `marcarCorrida`; encendidos →
  sí.

```comprobar
usa: FRASE_FECHA_SIN_PLAZO en src/app/actions/asistente-virtual.ts
usa: montoDelPedidoEnElServidor en src/app/actions/fiesta/portal.actions.ts
usa: Monto a calcular en src/components/fiestas/panels/portal-cliente.tsx
usa: tareaApagada en src/lib/blog/suscriptores.ts
usa: apagada en src/app/api/cron/blog-suscriptores-mensual/route.ts
usa: tareaApagada en src/lib/automatico/al-entrar-a-la-app.ts
prueba: src/__tests__/el-asistente-no-promete-plazo.test.ts
prueba: src/__tests__/el-pedido-de-invitados-lo-calcula-la-app.test.ts
prueba: src/__tests__/el-blog-apagado-no-figura-al-dia.test.ts
```

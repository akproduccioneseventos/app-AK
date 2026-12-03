# Orden 397 — Robot, vuelta 35 (3/12/2026): el gemelo del cobro por día de Uruguay, el multiagente por fiesta, y sueldos en $0

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 396** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1
a 4 tocan plata o quién ve qué: los revisa Claude línea por línea.

## Bloque 1 — El cobro de una factura busca su gemelo con el día de Uruguay (PRIMERO)
`src/lib/budget/pago-duplicado.ts` (~31-34, `mismoDia`) compara `fecha.slice(0, 10)`, que para un ISO con hora es el día
de Greenwich. La copia de la factura trae `fecha: pago.paymentDate` (`src/app/actions/invoices.ts` ~836) y, si hay
gemelo, `src/app/actions/presupuestos.ts` (~1037-1038) no la suma. Cobro a mano de $5.000 el 2/12 a las 9:00 y cobro en
la factura de $5.000 el 1/12 a las 23:00 (Uruguay, `2026-12-02T02:00Z`): se toma como gemelo y el presupuesto queda con
$5.000 en vez de $10.000. Al revés (a mano el 1/12 a las 22:30), se suma dos veces.
- Función `diaEnUruguay(fecha)`: si es "AAAA-MM-DD" la deja; si trae hora, `hoyEnUruguay(new Date(fecha))`
  (`src/lib/utils.ts` ~38). `mismoDia` compara con esa.

## Bloque 2 — El multiagente sólo lee y cierra la fiesta que te toca
- `src/app/actions/multiagent.ts`: `sendMultiAgentMessage` (~40) y `sendPersistentMultiAgentMessage` (~115-135) sólo miran
  la sesión. El chequeo de fiesta está en la ruta (`src/app/api/multiagent/message/route.ts` ~121-141), pero la acción se
  llama directo: un operador de la fiesta A pide con `fiestaId` = B y `src/ai/flows/multiagent-flow.ts` (~360-404) le
  arma el contexto con las tareas, invitados y memoria de B. Con `fiestaId`, las dos acciones llaman
  `requireEventPermission(fiestaId, …)` (`src/lib/auth/event-access.ts`) con los mismos permisos que la ruta, en una
  función `exigirLaFiestaDelMultiagente`.
- `cerrarFiestaConRetroalimentacion` (~730-735) pide un permiso del multiagente y cierra cualquier fiesta: escribe el
  resumen en la memoria de B y devuelve sus tareas. Que pase por `exigirLaFiestaDelMultiagente` antes de leer.
- La herramienta `buscar_fiestas` (`src/lib/multiagent/encargado.ts` ~226-245): a quien no es ADMINISTRACION ni
  ORGANIZACION le lista sólo sus fiestas asignadas.

## Bloque 3 — Aceptar una propuesta de plata pide el mismo permiso que verla
`src/lib/asistente/propuestas-service.ts` (~588-630, `getPropuestasParaUsuario`) esconde las propuestas de plata a quien
no tiene CONTABILIDAD ni ADMINISTRACION, pero `aceptarPropuestaAction`, `posponerPropuestaAction`,
`descartarPropuestaAction` y `tomarPropuestaAction` (`src/app/actions/asistente-proactivo.actions.ts` ~74) no lo vuelven a
mirar. Sacá la regla a `puedeVerLaPropuesta(propuesta, perfil)` en `propuestas-service.ts`, usala en la bandeja y en las
cuatro acciones (que devuelven "Esa propuesta no es de tu área").

## Bloque 4 — El sueldo del rol también en el historial y en el resumen de partes; y un recibo por fiesta en el reporte
- `src/app/(app)/empleados/[id]/historial/page.tsx` (~104) y `src/app/(app)/empleados/page.tsx` (~275) leen
  `eventSalary` crudo. Cuando lo asigna la secretaria, `src/app/actions/fiesta/personal.actions.ts` (~128) lo deja en 0 **a
  propósito** (lo resuelve el rol: no lo toques). Los dos pasan a `resolverSueldoDelRol`
  (`src/lib/fiesta/sueldo-del-rol.ts`), como los recibos y los costos. Rol Mozo $2.000 → historial y partes dicen $2.000.
- `src/components/panels/empleados--reporte.tsx` (~118-140): con dos roles en la misma fiesta, el mismo recibo se suma en
  cada fila. Juan, Mozo + Barra, recibo de $4.800 → "total con aportes" $9.600. Mostrá el recibo **una vez por fiesta**
  (una fila con los dos roles juntos, función `unaFilaPorFiesta`); los aportes con el porcentaje de cada rol
  repartido por su parte del sueldo.

## Bloque 5 — Fechas que se cuentan en Greenwich
- `src/lib/contratos/hitos.ts` (~26-34): con una firma con hora (`presupuesto.timestamp`,
  `src/lib/contratos/generar-textos-contrato.ts` ~109), `getFullYear/getMonth/getDate` dependen del reloj del servidor:
  firma el 30/11 a las 22:30 en Uruguay da los hitos un día después. Pasá la firma por `diaEnUruguay` (bloque 1) antes de
  `parseUruguayDate`.
- `src/app/actions/presupuestos.ts` (~232-238): "primera vez que lo ve hoy" con `toISOString().slice(0, 10)`: a las 21:10
  avisa de nuevo. Usá `hoyEnUruguay()` para hoy y `diaEnUruguay(prevIso)` para la anterior.
- `src/app/actions/fiesta/video-vida.actions.ts` (~197-199): con la lectura fallida suma 1 aunque sea un reemplazo, y el
  cliente ve "¡Fotos recibidas! (10 de 10)" con 9. Si falla la lectura, el conteo queda como estaba
  (`fiesta.videoVida.uploadedCount ?? 0`) y `photosUploaded` no cambia.

## Bloque 6 — Lo que se guarda y lo que se publica
- Mesas del cliente: `src/app/portal/mesas/mesas-del-cliente.tsx` (~93-100) manda la decoración **entera** que leyó al
  abrir para cambiar sólo `seatingMode`, y `mutarDecoracion` (`src/app/actions/fiesta/decoracion.actions.ts` ~62-72)
  copia cada clave: se pierden las fotos del moodboard subidas en el medio. Nueva acción `cambiarModoDeMesas(fiestaId,
  mode)` que manda sólo `{ seatingMode }`.
- Publicar programados: `src/app/actions/tareas-automaticas.actions.ts` (~87-88 y ~132-133) marca corrida sin mirar el
  resultado de `procesarPosteosProgramados()` (`src/lib/presencia-digital/publicador.ts` ~937 devuelve `ok` y
  `fallados`). Con `ok: false`, `marcarFallo` con los errores (función `posteosQueNoSalieron(resultado)` que arma el texto), como hace la ruta
  (`src/app/api/cron/publicar-programados/route.ts` ~35-41). Si hacés antes la orden 394 bloque 1 (registro con
  `ejecutar`), esta regla va adentro del `ejecutar` de la tarea.
- Respuestas públicas a comentarios: `sanitizarTextoRespuesta` (`src/lib/social-media/clasificador-comentarios.ts` ~39-41)
  no saca "15 mil pesos", "15.000 mil" ni "quince mil pesos". Sumá `\d+\s*mil`, los números de uno a mil escritos con
  palabras seguidos de "mil" o de una moneda, y "millón". En público nunca un precio (decisión del dueño).

## Barrido en toda la app
- **Pregunta 294** (un "mismo día" que compara el texto de una fecha con hora): buscá `.slice(0, 10) ===` y
  `.slice(0, 10) !==` en `src/lib/` y `src/app/actions/`. Plata: listalo, lo revisa Claude.
- **Pregunta 295** (una acción que la ruta protege por fiesta y se puede llamar directo sin esa protección): buscá en
  `src/app/actions/` las acciones con `fiestaId` que no llaman `requireEventPermission`, y su ruta en `src/app/api/`.
- **Pregunta 296** (una lista que esconde algo y la acción sobre ese algo no vuelve a mirar): buscá filtros de
  `puedeVerPlata` o `autorizadoPlata` y las acciones que reciben el id de lo filtrado.
- **Pregunta 297** (un recibo o pago buscado por persona y fiesta adentro de un recorrido por roles): buscá
  `.find(` de recibos dentro de un `.map(` de asignaciones.
- **Pregunta 298** (un filtro de precios que sólo ve cifras): buscá los `replace(` que sacan precios y probalos con "mil".
- **Pregunta 270**, caso nuevo: mesas del cliente. **Pregunta 92**, caso nuevo: publicar programados desde la app.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-gemelo-del-cobro-mira-el-dia-de-uruguay.test.ts`: el caso de los dos $5.000 → $10.000.
- `src/__tests__/el-multiagente-pide-la-fiesta.test.ts`: operador de A con `fiestaId` = B → rechazado en las tres acciones.
- `src/__tests__/aceptar-una-propuesta-de-plata-pide-permiso.test.ts`: perfil NOCHE acepta una de cobros → rechazado.
- `src/__tests__/el-sueldo-del-rol-en-el-historial.test.ts`: `eventSalary: 0` y rol $2.000 → $2.000; dos roles y un recibo
  de $4.800 → total $4.800 más aportes.
- `src/__tests__/el-filtro-de-precios-entiende-mil.test.ts`: "arrancamos en quince mil pesos" y "15 mil pesos" salen sin
  el precio.

```comprobar
usa: diaEnUruguay en src/lib/budget/pago-duplicado.ts
usa: diaEnUruguay en src/lib/contratos/hitos.ts
usa: exigirLaFiestaDelMultiagente en src/app/actions/multiagent.ts
usa: requireEventPermission en src/app/actions/multiagent.ts
usa: Esa propuesta no es de tu área en src/app/actions/asistente-proactivo.actions.ts
usa: puedeVerLaPropuesta en src/lib/asistente/propuestas-service.ts
usa: resolverSueldoDelRol en src/app/(app)/empleados/[id]/historial/page.tsx
usa: resolverSueldoDelRol en src/app/(app)/empleados/page.tsx
usa: unaFilaPorFiesta en src/components/panels/empleados--reporte.tsx
usa: diaEnUruguay(prevIso) en src/app/actions/presupuestos.ts
usa: cambiarModoDeMesas en src/app/portal/mesas/mesas-del-cliente.tsx
no-usa: updateDecoracionFiestaActual en src/app/portal/mesas/mesas-del-cliente.tsx
usa: posteosQueNoSalieron en src/app/actions/tareas-automaticas.actions.ts
usa: millón en src/lib/social-media/clasificador-comentarios.ts
no-usa: (fiesta.videoVida.uploadedCount ?? 0) + 1 en src/app/actions/fiesta/video-vida.actions.ts
prueba: src/__tests__/el-gemelo-del-cobro-mira-el-dia-de-uruguay.test.ts
prueba: src/__tests__/el-multiagente-pide-la-fiesta.test.ts
prueba: src/__tests__/aceptar-una-propuesta-de-plata-pide-permiso.test.ts
prueba: src/__tests__/el-sueldo-del-rol-en-el-historial.test.ts
prueba: src/__tests__/el-filtro-de-precios-entiende-mil.test.ts
```

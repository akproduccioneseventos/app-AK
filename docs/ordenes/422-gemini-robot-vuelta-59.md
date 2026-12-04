# Orden 422 — Robot, vuelta 59 (4/12/2026): sueldos y costos que le llegan al equipo sin permiso, el vigilante de publicidad que dice "sin novedades" sin leer, el plazo para cancelar, y avisos que dicen más de lo que pasó

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 421** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 1 es
permisos y plata: lo revisa Claude línea por línea.

## Bloque 1 — A la persona del equipo le llega la fiesta recortada por su perfil (PRIMERO)
`getFiestaActual` (`src/app/actions/fiesta/fiesta.actions.ts` ~253-258) y `getFiestaBySlug` (~836-845) hacen
`(await quienEsElEquipo())(f) ? f : paraAfuera(f)`: al equipo le devuelven la fiesta **cruda**. `getFiestas` usa
`requireEquipo` (~125-135), que sí pasa por `recortarFiestaPorPerfil` (sin `SUELDOS` saca `eventSalary`, sin `GANANCIAS` saca
`gestionCostos`, sin `CONTABILIDAD` saca `planDePagos`, `pagosProveedores`, `contratoDatos`). Ejemplo: la secretaria abre
Facturas (`src/app/(app)/invoices/page.tsx` ~46, llama `getFiestaActual`) y recibe `eventSalary: 3000` y los costos; un
operador asignado recibe el plan de pagos.
- Una función `mostrarSegunQuienPide()` con la misma decisión que `requireEquipo` pero **sin tirar error** a quien no es del
  equipo (estas dos son públicas a propósito): equipo → `recortarFiestaPorPerfil(f, usuario)`; el resto → `paraAfuera(f)`.
  Que la usen las dos funciones. No cambies `getFiestas` ni `paraAfuera`.

## Bloque 2 — El vigilante de publicidad no dice "sin novedades" si no pudo leer Meta
`src/lib/agentes/motor-agentes.ts` (~897-910): si `loadMetaCommercialMetrics` falla (token vencido), el `catch` sólo suma un
renglón y el registro queda `estado: 'sin_novedades'`; `ejecutarAgentesAutonomos` (~973) anota "Ejecutó automáticamente" y la
tarea `asistente_proactivo` (`src/lib/automatico/al-entrar-a-la-app.ts` ~358-361) queda al día. En el `catch`, que el registro
quede `estado: 'error'` (como ~163, ~223, ~391) y que eso cuente como falla de la corrida (variable `lecturaDeMetaFallida`).

## Bloque 3 — "Escribir nota del blog" no dice "listo" si no escribió
`src/app/actions/tareas-automaticas.actions.ts` (~112-119): si `runMarketingAutomation` devuelve `skipped: true` (otra corrida
la está escribiendo, `src/lib/marketing-automation.ts` ~95-104) o `ranSeo: false`, devuelve igual `{ success: true }` y la
pantalla dice que salió. Que devuelva `{ success: false, error: res.message || 'Ya se está escribiendo una nota: probá en un rato' }`
en esos dos casos. Y en el mismo archivo (~68, 80, 88, 117, 127, 133, 145) las llamadas a `marcarCorrida` desde un botón
pasan `origen: 'a_mano'` (o el valor que corresponda de `OrigenDisparo`, `src/lib/automatico/tareas-automaticas.ts` ~153),
para que el panel no diga "despertador".

## Bloque 4 — El plazo para cancelar la asistencia incluye el día que dice el texto
`src/app/invitacion/[fiestaId]/invitado/[guestId]/page.tsx` (~422-427) y `src/app/invitacion/[fiestaId]/rsvp/page.tsx`
(~333-337): el texto dice "hasta el miércoles 10 de diciembre" y el botón desaparece ese mismo día. El corte es el **final**
de ese día en Uruguay (23:59:59), con una función compartida `ultimoDiaParaCancelar(fechaEvento)` que usan las dos
pantallas para el texto y para la decisión. No cambies los 7 días.

## Bloque 5 — Tres chicos
- `src/components/landing/HeroSection.tsx` (~60-63): "dentro de dos meses" se calcula con `setMonth` sin fijar el día: el
  31/12 da marzo y el 31/07 da octubre. Poné `d.setDate(1)` antes de sumar los meses.
- `src/app/api/google/oauth/callback/route.ts` (~56-64) pone `connected=1` aunque `saveGoogleWorkspaceAccountFromOAuth`
  devuelva `error` (`src/app/actions/google-workspace.ts` ~196-201). Si el resultado trae `error`, redirigí con ese error
  (función `conectadoDeVerdad` en la ruta).
- `createBarmanManualOrder` (`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~1084-1094): sin stock suficiente sirve
  igual (está bien: el barman tiene la botella en la mano) pero el cartel (`src/app/evento/barra/[fiestaId]/barman/page.tsx`
  ~179) dice "Trago descontado del stock". Que la acción devuelva `stockCorto: ['Fernet']` y el cartel diga "Registrado. El
  stock de Fernet quedó en cero: revisá el conteo".

## Barrido en toda la app
- **Pregunta 376** (una función pública a propósito que, para el equipo, devuelve el dato entero sin el recorte por
  perfil): buscá en `src/app/actions/` los `quienEsElEquipo())(` que devuelven el objeto tal cual. Permisos: listalo, lo
  revisa Claude.
- **Pregunta 377** (un agente o tarea que, si falla la lectura de afuera, cierra como "sin novedades"): buscá en
  `src/lib/agentes/` y `src/lib/automatico/` los `catch` que sólo hacen `push` a una lista de hallazgos.
- **Pregunta 378** (sumar meses a una fecha sin fijar el día): buscá `setMonth(` en `src/` sin un `setDate(1)` antes.
- **Pregunta 379** (un plazo "hasta el X" que corta al empezar el día X): buscá `setDate(` con `- 7`, `- 1`, `- 30` en
  `src/app/` y mirá si el texto y la comparación hablan del mismo momento.
- **Pregunta 350**, casos nuevos: la nota del blog y el Google conectado. **Pregunta 4**, caso nuevo: el cartel del barman.

## Qué tiene que comprobar cada prueba
- `src/__tests__/al-equipo-le-llega-lo-de-su-perfil.test.ts`: sesión de secretaria → `getFiestaActual` sin `eventSalary` ni
  `gestionCostos`; operador asignado → sin `planDePagos`.
- `src/__tests__/el-vigilante-no-dice-sin-novedades-sin-leer.test.ts`: Meta tira error → registro con `estado: 'error'`.
- `src/__tests__/el-plazo-para-cancelar-incluye-el-dia.test.ts`: fiesta el 17/12 → el 10/12 a las 20:00 de Uruguay todavía se
  puede; el 11/12 a las 0:30 ya no.
- `src/__tests__/dentro-de-dos-meses.test.ts`: 31/12/2026 → "2027-02"; 31/07/2026 → "2026-09".

```comprobar
usa: mostrarSegunQuienPide en src/app/actions/fiesta/fiesta.actions.ts
no-usa: return (await quienEsElEquipo())(elegida) ? elegida : paraAfuera(elegida); en src/app/actions/fiesta/fiesta.actions.ts
usa: lecturaDeMetaFallida en src/lib/agentes/motor-agentes.ts
no-usa: if (!res?.skipped && res?.ranSeo !== false) { en src/app/actions/tareas-automaticas.actions.ts
usa: ultimoDiaParaCancelar en src/app/invitacion/[fiestaId]/invitado/[guestId]/page.tsx
usa: ultimoDiaParaCancelar en src/app/invitacion/[fiestaId]/rsvp/page.tsx
usa: setDate(1) en src/components/landing/HeroSection.tsx
usa: stockCorto en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: conectadoDeVerdad en src/app/api/google/oauth/callback/route.ts
usa: stockCorto en src/app/evento/barra/[fiestaId]/barman/page.tsx
prueba: src/__tests__/al-equipo-le-llega-lo-de-su-perfil.test.ts
prueba: src/__tests__/el-vigilante-no-dice-sin-novedades-sin-leer.test.ts
prueba: src/__tests__/el-plazo-para-cancelar-incluye-el-dia.test.ts
prueba: src/__tests__/dentro-de-dos-meses.test.ts
```

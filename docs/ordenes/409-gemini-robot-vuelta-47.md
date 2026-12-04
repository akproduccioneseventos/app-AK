# Orden 409 — Robot, vuelta 47 (4/12/2026): la IA de reuniones antes del permiso, plantillas que se pisan con la de fábrica, borrar un insumo en uso, y botones de los asistentes

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 408** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 1 es
permisos y el 3 es comida: los revisa Claude línea por línea.

## Bloque 1 — Procesar una reunión con IA pide permiso de la fiesta ANTES de subir el audio y llamar a la IA (PRIMERO)
`processReunionIntelligence` (`src/app/actions/meeting-intelligence.ts` ~256) sólo pide `requireAppSession()`. Después
lee la fiesta (~268), sube el audio (`uploadAudioIfPresent`, ~276) y manda la transcripción con el contexto de la fiesta
a la IA (`analyzeMeetingTranscript`, ~286). Recién al guardar (`saveFiesta`, ~346) se rechaza a quien no tiene permiso:
el perfil `personal` sube audio y gasta IA con datos de una fiesta ajena.
- Cambiá `requireAppSession()` por `requireEventPermission(fiestaId, [PERMISOS.ORGANIZACION, PERMISOS.CRM])` (el mismo
  que usa `syncReunionToGoogleWorkspace`, `src/app/actions/google-workspace-extended.ts` ~350), **antes** de leer la
  fiesta. Sin permiso: `{ success: false, error: 'Sin permiso para esta fiesta' }`.

## Bloque 2 — Las plantillas maestras no se pisan con la de fábrica si la lectura falló
- `getMeetingMasterTemplate` (`src/app/actions/meeting-checklist.ts` ~32-34) devuelve `readData(TEMPLATE_FILE,
  defaultTemplate)`: si falla, la pantalla (`src/components/settings/panels/templates--reuniones.tsx` ~26-27) muestra la
  de fábrica como si fuera la propia y al guardar (~60, `writeData` ~40) borra la real.
- Igual `getCargaOperativaMasterTemplate` (`src/app/actions/fiesta/carga-operativa.actions.ts` ~334-336) con
  `src/components/settings/panels/templates--carga-operativa.tsx` (~80-82 y ~99).
- En las dos acciones de lectura: si `esLecturaFallida(valor)`, devolvé `{ plantilla: null, lecturaFallida: true }`
  (función `plantillaLeida`); la pantalla muestra "No se pudo leer la plantilla: probá de nuevo" y deja **deshabilitado**
  "Guardar". No se toca `writeData`.

## Bloque 3 — Borrar un insumo que usan los menús no pasa si no se pudieron leer los menús
`deleteInsumoInterno` (`src/app/actions/insumos.ts` ~258-296) mira con `comprobarMenusEnUso` → `getMenus()` →
`armarMenus` → `readMenusFile` (`src/app/actions/menus-catering.ts` ~184 y ~238), que devuelve `[]` si la lectura falla:
"Queso cremoso" se borra aunque esté en tres menús y los costos de esas recetas quedan mal.
- `readMenusFile` devuelve la marca; `comprobarMenusEnUso` (o una función nueva `menusQueUsanElInsumo`) corta con
  "No se pudieron leer los menús: no se borró el insumo" si `esLecturaFallida`.

## Bloque 4 — "Te notificaremos cuando sea aprobado" no se promete si nadie avisa
`src/app/(app)/presupuestos/[id]/ver/page.tsx` (~612): el cliente informa un pago con su enlace y ve "Tu pago fue enviado
para confirmación. Te notificaremos cuando sea aprobado.". Al aprobarlo (`confirmPagoCliente`,
`src/app/actions/presupuestos.ts` ~1510-1520) sólo se avisa al equipo: al cliente no le llega nada. No se agrega ningún
mensaje automático al cliente (regla del dueño). Que diga: "Tu pago quedó informado. Cuando el equipo lo confirme lo vas
a ver en este presupuesto.".

## Bloque 5 — Los botones de los tres asistentes se tocan con el dedo
`min-h-10 min-w-10` (o `h-10 w-10`), sin cambiar diseño:
- `src/components/invitacion/AsistenteDelInvitado.tsx` (~160): cerrar, `p-1` (28 px).
- `src/components/portal/AsistenteDelCliente.tsx` (~257, ~269, ~286 llamada por voz `h-8`; ~298 cerrar `h-8 w-8`; ~355
  enviar `h-9 w-9`).
- `src/components/public/AsistenteVirtual.tsx` (~213 cerrar `p-2`; ~326 enviar `p-2.5` con ícono `w-4`).

## Barrido en toda la app
- **Pregunta 337** (una acción que gasta IA, sube archivos o manda datos afuera antes de mirar el permiso): buscá en
  `src/app/actions/` las funciones con `requireAppSession()` que después llaman `upload`, `analyze`, `generate` o la IA.
  Permisos: listalo, lo revisa Claude.
- **Pregunta 338** (una plantilla u objeto leído con `readData(…, porDefecto)` que la pantalla guarda entero): buscá
  `readData<` con un `default…` como segundo argumento en `src/app/actions/` y mirá si hay un `save…` que haga
  `writeData` del mismo archivo.
- **Pregunta 339** (una promesa de aviso futuro sin nadie que lo mande): buscá "Te notificaremos", "te avisamos", "te
  vamos a avisar" en `src/app/` y `src/components/` y mirá si hay una acción que mande ese aviso.
- **Pregunta 332**, caso nuevo: borrar un insumo con los menús sin leer. **Pregunta 280**, casos nuevos: los asistentes.

## Qué tiene que comprobar cada prueba
- `src/__tests__/la-ia-de-reuniones-pide-permiso.test.ts`: perfil `personal` → no se llama a `uploadAudioIfPresent` ni
  a `analyzeMeetingTranscript`.
- `src/__tests__/las-plantillas-no-se-pisan.test.ts`: lectura fallida → `lecturaFallida: true` y sin plantilla.
- `src/__tests__/no-se-borra-un-insumo-sin-leer-los-menus.test.ts`: menús con lectura fallida → no se llama a
  `deleteDataItem`.

```comprobar
usa: requireEventPermission en src/app/actions/meeting-intelligence.ts
usa: plantillaLeida en src/app/actions/meeting-checklist.ts
usa: plantillaLeida en src/app/actions/fiesta/carga-operativa.actions.ts
usa: No se pudo leer la plantilla en src/components/settings/panels/templates--reuniones.tsx
usa: No se pudo leer la plantilla en src/components/settings/panels/templates--carga-operativa.tsx
usa: no se borró el insumo en src/app/actions/insumos.ts
no-usa: Te notificaremos cuando sea aprobado en src/app/(app)/presupuestos/[id]/ver/page.tsx
no-usa: className="p-1 rounded-full hover:bg-white/20 text-white/80 hover:text-white transition-colors" en src/components/invitacion/AsistenteDelInvitado.tsx
no-usa: rounded-full h-8 w-8 en src/components/portal/AsistenteDelCliente.tsx
no-usa: className="p-2 hover:bg-white/10 rounded-full transition-colors" en src/components/public/AsistenteVirtual.tsx
prueba: src/__tests__/la-ia-de-reuniones-pide-permiso.test.ts
prueba: src/__tests__/las-plantillas-no-se-pisan.test.ts
prueba: src/__tests__/no-se-borra-un-insumo-sin-leer-los-menus.test.ts
```

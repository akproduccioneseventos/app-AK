# Orden 399 — Robot, vuelta 37 (3/12/2026): servicios por tramos en $0, el plan firmado, la barra y carteles que no se cumplen

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 398** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1
a 4 tocan plata, stock de la barra o quién puede qué: los revisa Claude línea por línea.

## Bloque 1 — Un servicio por tramos no vale $0 por caer en un hueco (PRIMERO)
`src/lib/calculations.ts` (~105-108): `tramosDePrecio.find(desde <= invitados <= hasta)` y `tramo?.precio || 0`. Con tramos
1-50 a $30.000 y 60-150 a $50.000, 55 invitados dan $0; con un tramo hasta 100 y 120 invitados, $0. El presupuesto
(`src/app/actions/presupuestos.ts` ~430-438) se guarda sin ese servicio y sin aviso.
- Función `precioDelTramo(tramos, invitados)` en `src/lib/calculations.ts`: si cae en un hueco, toma el tramo
  siguiente; si pasa el último, el último. Devuelve también `fueraDeTramo: true` y el presupuesto lo muestra
  ("Precio del tramo más cercano: revisalo").
- Al guardar el servicio (`src/app/actions/servicios-empresa.ts` ~150), los tramos tienen que ir sin huecos ni
  superpuestos y empezar en 1: si no, "Los tramos tienen que cubrir todas las cantidades, sin huecos".

## Bloque 2 — El panel del contrato muestra el plan firmado, no uno de hoy
`src/components/panels/doc--contrato-servicio.tsx`: la carga pone el plan guardado (~148), pero `setFiesta` (~136) dispara
`recalcularPlan` (~91-99), que llama `generarPlanPagos` desde **hoy** (`src/lib/planPagos.ts` ~66 y ~86-87). Firma 1/9,
evento 1/3/2027: el contrato y el portal dicen el 30% al 31/10 y el panel, al 1/1/2027.
- Con plan guardado (`contratoDatos.planPagos`), el panel muestra ese y **no** recalcula (bandera `planGuardadoManda`);
  sólo recalcula cuando el operador cambia el mínimo o el porcentaje en un contrato no firmado.
- `generarPlanPagos` recibe la fecha de firma como base opcional (`desde`); sin firma, hoy.

## Bloque 3 — Sincronizar la fiesta desde el presupuesto pide permiso antes de escribir
`syncFiestaFromBudget` (`src/app/actions/fiesta/fiesta.actions.ts` ~1338) sólo pide sesión, guarda (`saveFiesta` ~1551) y
recién después llama a `syncLaundryCosts` (`src/app/actions/fiesta/costos.actions.ts` ~244), que pide permiso: un operador
sin permiso reescribe bebidas, repostería y decoración de la fiesta, y la pantalla dice que falló. Al principio,
`requireEventPermission(fiestaId, [ORGANIZACION, CONTABILIDAD, INSUMOS])`, en una función
`exigirPermisoParaSincronizar`.

## Bloque 4 — La barra: un reintento cancelado no es un pedido, y la configuración no pisa lo de otro
- `createBarDrinkOrder` (`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~848-853) devuelve el pedido repetido sin
  mirar su estado. Ana cambia Ron por Gin, falla cancelar el Ron, se cancela el Gin; Ana toca Gin de nuevo: vuelve el Gin
  **cancelado** como éxito, se cancela el Ron y queda sin nada con "Pedido registrado". Si el repetido está
  `cancelado`, se crea uno nuevo con otro id (función `pedidoRepetidoVigente`).
- `saveBarraTecnologicaSettings` (~800-806, `normalizeSettings(settings, fresca)`) guarda la configuración entera que
  leyó la pestaña: otra pestaña apagó la barra, ésta cambia el hashtag y la vuelve a prender. El panel
  (`src/components/panels/fiesta--barra-tecnologica.tsx` ~99-108) manda sólo los campos que cambió
  (`camposQueCambiaron(original, actual)`) y el servidor los aplica sobre la fresca. Y `saveSettings` con
  `try/finally` para que el botón no quede en "guardando".
- `updateBarDrinkOrderStatusInternal` (~1262-1331) y `cancelBarDrinkOrder` (~1164): con la base cortada caen al respaldo y
  dicen "Pedido no encontrado". Si la transacción falló, devolver "No se pudo conectar: probá de nuevo".

## Bloque 5 — Carteles que dicen lo que no pasó
- `src/app/evento/social/[fiestaId]/page.tsx` (~893): "Foto publicada" también para un video, que siempre va a revisión
  (`src/lib/social-fiesta/guardrails.ts` ~55). Que la acción devuelva `moderationStatus` y el cartel diga "Tu video
  quedó para revisión" cuando sea `pending`.
- `src/app/evento/barra/[fiestaId]/page.tsx` (~1673): "Enviada a la pantalla gigante" sin mirar `publicacion`. El cartel
  grande usa el mismo texto que el aviso (~850-854) según `publicacion` (función `textoDeLaPublicacion`).
- `src/lib/agentes/motor-agentes.ts` (~861): Meta con error (token vencido) se informa como "no está configurado" y la
  corrida queda al día. Con `connectionStatus === 'error'` o el `catch` (~897), el registro va con `estado: 'error'` y el
  texto "La conexión con Meta falló: revisá el permiso".

## Bloque 6 — Confirmar una reunión desde el chat, como desde la voz
`src/app/actions/multiagent.ts` (~158-162): un "sí" de cualquiera con CRM confirma `agendar_reunion`, que manda la
invitación de Google al cliente; la voz (`src/app/api/asistente/voz-en-vivo/accion/route.ts` ~105-111) lo deja sólo al
dueño. Que el chat use la misma regla (función compartida `soloElDuenioConfirmaFechas`), y que la acción pendiente guarde
quién la propuso: sólo esa persona la confirma.

## Bloque 7 — El portal del cliente se toca bien en el celular
- `src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx` (~2003 y ~2009): los círculos de color `w-7 h-7` → 44 px
  (`w-11 h-11`).
- `src/app/portal/mesas/mesas-del-cliente.tsx` (~430): el selector de mesa `h-8 text-xs` → `min-h-11 text-sm`.
- `src/app/portal/c/[accessKey]/PublicPortalView.tsx` **no la importa ninguna pantalla**. Lo que la orden 390 (bloque 6)
  pedía ahí, hacelo en la pantalla que se usa (`PublicPortalClientExperience.tsx`) si tiene la lista de "lo que tenés
  que llevar"; y borrá `PublicPortalView.tsx` si sigue sin uso.

## Barrido en toda la app
- **Pregunta 302** (un precio que sale de buscar en una tabla y, si no encuentra, vale cero): buscá `?.precio || 0` y
  `?.precio ?? 0` después de un `.find(` en `src/lib/` y `src/app/actions/`. Plata: listalo, lo revisa Claude.
- **Pregunta 303** (una pantalla que muestra lo guardado y un efecto lo pisa con un cálculo de hoy): buscá `useEffect`
  que llaman a `generar…`/`recalcular…` con dependencias que cambian al cargar.
- **Pregunta 304** (un repetido devuelto como éxito sin mirar si sigue vigente): buscá `yaEsta`/`existente` devueltos
  con `success: true` en `src/app/actions/`.
- **Pregunta 305** (un error de conexión informado como "no configurado" o "no encontrado"): buscá `!== 'connected'` y
  los respaldos que terminan en "no encontrado".
- **Pregunta 295**, caso nuevo: `syncFiestaFromBudget`. **Pregunta 270**, caso nuevo: la configuración de la barra.

## Qué tiene que comprobar cada prueba
- `src/__tests__/un-servicio-por-tramos-no-vale-cero.test.ts`: los dos casos → $50.000 y `fueraDeTramo`; guardar tramos con
  hueco → error.
- `src/__tests__/el-panel-muestra-el-plan-firmado.test.ts`: con plan guardado, el panel muestra sus fechas.
- `src/__tests__/sincronizar-pide-permiso.test.ts`: operador sin permiso → error y la fiesta sin cambios.
- `src/__tests__/la-barra-no-revive-un-cancelado.test.ts`: el caso de Ana → queda un Gin activo; dos pestañas → la barra
  sigue apagada.
- `src/__tests__/la-reunion-del-chat-la-confirma-el-duenio.test.ts`: perfil CRM dice "sí" → no se agenda.

```comprobar
usa: precioDelTramo en src/lib/calculations.ts
usa: Los tramos tienen que cubrir todas las cantidades en src/app/actions/servicios-empresa.ts
usa: planGuardadoManda en src/components/panels/doc--contrato-servicio.tsx
usa: exigirPermisoParaSincronizar en src/app/actions/fiesta/fiesta.actions.ts
usa: pedidoRepetidoVigente en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: camposQueCambiaron en src/components/panels/fiesta--barra-tecnologica.tsx
usa: No se pudo conectar: probá de nuevo en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: Tu video quedó para revisión en src/app/evento/social/[fiestaId]/page.tsx
usa: textoDeLaPublicacion en src/app/evento/barra/[fiestaId]/page.tsx
usa: La conexión con Meta falló en src/lib/agentes/motor-agentes.ts
usa: soloElDuenioConfirmaFechas en src/app/actions/multiagent.ts
usa: soloElDuenioConfirmaFechas en src/app/api/asistente/voz-en-vivo/accion/route.ts
no-usa: w-7 h-7 rounded-full border-2 en src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx
no-usa: "h-8 text-xs w-[110px]" en src/app/portal/mesas/mesas-del-cliente.tsx
prueba: src/__tests__/un-servicio-por-tramos-no-vale-cero.test.ts
prueba: src/__tests__/el-panel-muestra-el-plan-firmado.test.ts
prueba: src/__tests__/sincronizar-pide-permiso.test.ts
prueba: src/__tests__/la-barra-no-revive-un-cancelado.test.ts
prueba: src/__tests__/la-reunion-del-chat-la-confirma-el-duenio.test.ts
```

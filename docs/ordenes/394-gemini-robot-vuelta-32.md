# Orden 394 — Robot, vuelta 32 (3/12/2026): las tareas que no se pueden correr, restaurar sin pisar, y datos de salud de los invitados

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 393** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 2
y 3 tocan plata y quién ve qué: los revisa Claude línea por línea.

## Bloque 1 — "Ejecutar ahora" y "Poner al día" corren todas las tareas
`src/components/settings/panels/tareas-automaticas.tsx` (~536-553) muestra "Ejecutar ahora" en las 12 tareas, pero
`ejecutarTareaManual` (`src/app/actions/tareas-automaticas.actions.ts` ~102-150) sólo conoce 4 (`generate-blog-post`,
`metricas-de-redes`, `publicar-programados`, `recordatorios-de-pago`); las otras 8 dan "Tarea no reconocida." sin
registrar el fallo. Y `dispararTareasVencidasDeFondo` (~35-90) sólo pone al día 3.
- Cada tarea del registro (`src/lib/automatico/tareas-automaticas.ts` ~67-133) lleva su función `ejecutar` (la misma
  que llama su ruta de `src/app/api/cron/…`). Los dos botones usan ese registro: ninguna lista aparte de ids.
- Las que mandan mensajes a clientes siguen preparando en la bandeja (no mandan) y respetan su interruptor.
- Un fallo se registra con `marcarFallo`.

## Bloque 2 — Restaurar un respaldo con fusión no borra lo que no estaba en el respaldo
`src/lib/imports/confirmed-events-restore.ts` (~303-316): con `mergeCollections`, `readData('presupuestos.json', [])` y
`readData('customers.json', [])` con la lectura fallida devuelven `[]` marcado, `upsertCollectionById` (~229) lo copia
(`[...current]`) y la marca se pierde, y `writeData` guarda sólo lo del respaldo: se borran los presupuestos y clientes
que no estaban, con sus cobros. Leé con `readDataConDetalle`; si falló, se cancela la restauración y no se escribe nada.
Mejor aún, hacé la fusión adentro de `mutateGenericJsonArray` (`src/lib/generic-json-store.ts`).

## Bloque 3 — Lo de salud de los invitados no sale para afuera
`recortarFiestaParaAfuera` (`src/lib/fiesta/recortar-para-afuera.ts` ~66-72, `CAMPOS_PRIVADOS_DEL_INVITADO`) deja en
cada invitado `dietaryRestriction` e `isCeliac`, y `getFiestaActual` / `getFiestaBySlug`
(`src/app/actions/fiesta/fiesta.actions.ts` ~253 y ~836) devuelven la lista a cualquiera. Nombre y mesa quedan como
están (los usa la búsqueda de mesa, decisión del dueño), pero la restricción y la celiaquía de **los demás** no.
- Sumá `dietaryRestriction` e `isCeliac` a `CAMPOS_PRIVADOS_DEL_INVITADO`.
- Las pantallas del invitado que muestran **su propia** restricción (`src/app/invitacion/[fiestaId]/rsvp/page.tsx`,
  `src/app/invitacion/[fiestaId]/invitado/[guestId]/page.tsx`, `src/app/invitacion/[fiestaId]/invitacion-publica-client.tsx`)
  la tienen que seguir viendo por su enlace con token (`getPublicRsvpGuest` y parecidas). Comprobalo; si alguna la
  sacaba de la lista general, pasala a la del token.
- `src/app/evento/accesos/[fiestaId]/page.tsx` es del equipo: que lea con sesión del equipo.
- La prueba `src/__tests__/frontera-general-de-fiestas.test.ts` (~109-110) suma que `isCeliac` y `dietaryRestriction`
  **no** vengan.

## Bloque 4 — Botones de las estaciones que se pueden tocar
- `src/app/evento/espejo-magico/[fiestaId]/page.tsx`: filtros (~1870, `py-2 text-xs`, ~34 px) y categorías de estilos
  (~1480, `py-1 text-[10px]`, ~23 px): `min-h-10`.
- `src/app/evento/bogue/[fiestaId]/page.tsx`: marcos (~1311, `py-1.5 text-[10px]`, ~29 px): `min-h-10`. La fila (~1307)
  usa `justify-center` con `overflow-x-auto`: los marcos de la izquierda quedan fuera de alcance si no entran. Pasala a
  `justify-start sm:justify-center`.

## Bloque 5 — Lo que el invitado escribe como alergia también cuenta para la cocina
`condicionesDelInvitado` (`src/lib/catering/condiciones-del-invitado.ts` ~10-15) sólo lee `dietaryRestriction` e
`isCeliac`. Lo que se escribe como texto (`alergiasEspecificas`, desde el formulario de confirmación
`src/app/invitacion/[fiestaId]/rsvp/page.tsx` ~561 con un solo selector de dieta por grupo, y desde la planilla de la
orden 393) no lo cuenta nadie: Ana elige "Vegetariano" y escribe "celíaco" → la cocina ve 0 celíacos.
- `condicionesDelInvitado` también busca en `alergiasEspecificas` (sin acentos, minúscula) celíac/sin gluten, vegan,
  vegetar, lactos, marisc, frutos secos, y suma esas condiciones sin repetir.
- `src/lib/catering/choques-alergias.ts` (~28 y ~66) cuenta con `condicionesDelInvitado` en vez de mirar
  `dietaryRestriction`/`isCeliac` sueltos.
- Prueba: `src/__tests__/la-alergia-escrita-cuenta-para-la-cocina.test.ts` — "Vegetariano" + texto "celíaco" →
  vegetariano y celíaco; la hoja de cocina y los choques lo cuentan.

## Barrido en toda la app
- **Pregunta 282** (un botón que aparece para todo pero el servidor sólo sabe hacer algunos): buscá en
  `src/components/settings/` y `src/app/(app)/` las listas de botones armadas sobre un registro, cuya acción tiene un
  `if (id === …)` con menos casos que el registro.
- **Pregunta 271**, caso nuevo: la restauración con fusión. Buscá `upsertCollectionById(await readData` y parecidos.
- **Pregunta 283** (un dato de salud que viaja en una lista pública): buscá en `src/lib/fiesta/recortar-para-afuera.ts`
  y en las acciones sin sesión de `src/app/actions/` qué campos del invitado salen (alergias, dieta, accesibilidad).

## Qué tiene que comprobar cada prueba
- `src/__tests__/todas-las-tareas-se-pueden-correr.test.ts`: por cada tarea del registro, `ejecutarTareaManual` no
  devuelve "Tarea no reconocida.".
- `src/__tests__/restaurar-no-borra-lo-que-no-estaba.test.ts`: con la lectura de presupuestos fallida, la restauración
  con fusión no escribe.
- `src/__tests__/la-salud-de-los-invitados-no-sale.test.ts`: `getFiestaActual` sin sesión → ningún invitado trae
  `isCeliac` ni `dietaryRestriction`; con el enlace del invitado, el suyo sí.

```comprobar
no-usa: Tarea no reconocida. en src/app/actions/tareas-automaticas.actions.ts
usa: ejecutar en src/lib/automatico/tareas-automaticas.ts
usa: readDataConDetalle en src/lib/imports/confirmed-events-restore.ts
usa: 'isCeliac' en src/lib/fiesta/recortar-para-afuera.ts
usa: justify-start sm:justify-center en src/app/evento/bogue/[fiestaId]/page.tsx
usa: min-h-10 en src/app/evento/espejo-magico/[fiestaId]/page.tsx
usa: alergiasEspecificas en src/lib/catering/condiciones-del-invitado.ts
usa: condicionesDelInvitado en src/lib/catering/choques-alergias.ts
prueba: src/__tests__/la-alergia-escrita-cuenta-para-la-cocina.test.ts
prueba: src/__tests__/todas-las-tareas-se-pueden-correr.test.ts
prueba: src/__tests__/restaurar-no-borra-lo-que-no-estaba.test.ts
prueba: src/__tests__/la-salud-de-los-invitados-no-sale.test.ts
```

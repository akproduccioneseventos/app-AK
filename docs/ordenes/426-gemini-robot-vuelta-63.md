# Orden 426 — Robot, vuelta 63 (4/12/2026): el equipo que no cuenta los mozos, los 100 invitados inventados, la fecha de firma corrida, la respuesta doble en redes, los chats de otro asistente, los avisos al dueño con cualquier enlace y la música que se pierde

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 425** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 3, 5 y
6 son plata y permisos: los revisa Claude línea por línea.

## Bloque 1 — "Cuántos somos" cuenta los mozos
`personalRecomendado` (`src/lib/fiesta/personal-por-invitados.ts` ~26-28) suma chef, ayudantes, utileros y barman, pero
**no los mozos**. La usa la presentación (`src/app/presentacion-led/slides/equipo-slide.tsx` ~27 y ~84): con 100 invitados
dice 9 personas y la lista que arma la fiesta (`src/app/actions/fiesta.actions.ts` ~1384-1400, `addVacantes('Mozo',
Math.ceil(guests / 25))`) tiene 13.
- Agregá `mozosPorInvitados(invitados)` en el mismo archivo (`Math.ceil(n / 25)`, la misma regla de `fiesta.actions.ts`) y
  sumala en `personalRecomendado`. `fiesta.actions.ts` usa `mozosPorInvitados` para que las dos cuentas no se despeguen.
  No cambia ninguna cantidad de la lista: sólo el número que se muestra.

## Bloque 2 — El asistente no inventa 100 invitados
`src/app/actions/asistente-virtual.ts` ~197: `invitados: Number(data.invitados) || 100,`. Si el prospecto no dijo cuántos
son, el CRM queda con 100 y el presupuesto sale con 100. Sin dato, el campo queda vacío (`undefined`) y el asistente
pregunta "¿Cuántos invitados calculan?" (función `invitadosDichos`).

## Bloque 3 — La fecha de firma del contrato no se corre un día
`src/lib/contract-template.ts` ~124-128 y ~184: `parseDateUruguay(vars.fechaFirma)` toma los primeros 10 caracteres de un
ISO guardado en hora de Greenwich (`src/app/actions/crm.ts` ~800 y ~818, `fechaFirmaContrato: now`). Un contrato firmado
después de las 21:00 imprime el día siguiente, y con esa fecha se calculan los hitos del 30% y del 50%.
- Si `fechaFirma` trae hora (`T`), convertila al día de Uruguay (`America/Montevideo`) antes de tomar el día (función
  `diaDeFirmaEnUruguay`). Una fecha sin hora ("2026-12-04") se lee como hoy.

## Bloque 4 — La tarea de métricas toma el candado antes de contestar comentarios
`src/app/api/cron/metricas-de-redes/route.ts` ~72 llama `syncCommentsFromNetworks` sin `intentarAdquirirLock`; la otra
puerta sí lo toma (pregunta 365). Con las dos a la vez, la respuesta automática a un comentario sale dos veces
(`src/lib/social-media/comments-backfill.ts` ~386 y ~454). Tomá el mismo candado que usa
`src/app/api/cron/publicar-programados/route.ts` (~30) alrededor de la sincronización de comentarios, y liberalo en un
`finally`. Si no se obtiene, se saltea esa parte y se anota en la respuesta.

## Bloque 5 — Cada uno lee los chats de su asistente
`src/app/actions/multiagent.ts`: `getChatsMultiagente` (~495-502) y `getMemoriasMultiagente` (~525-528) piden sólo
`PERMISOS_MULTIAGENTE` y devuelven los chats de **todos** los asistentes: el operador lee las conversaciones del de
contabilidad y del comercial.
- Función `agentesQuePuedeVer()` que, por cada agente, mira su permiso (contable → CONTABILIDAD, comercial → CRM, el resto
  como hoy); las dos funciones filtran por esa lista. Si se pide un `agentType` que no puede ver, devuelve lista vacía.

## Bloque 6 — Un aviso al dueño no lleva a cualquier lado
`crearRecordatorioDesdeMultiagente` (`src/app/actions/multiagent.ts` ~659-692) pide sólo `requireAppSession()` y crea un
aviso para el dueño con `href` libre: cualquiera del equipo le manda al dueño un aviso que lleva a una página de afuera.
- Pedí `requirePermisoAlguno(...PERMISOS_MULTIAGENTE)` y aceptá sólo enlaces internos que empiecen con `/` y no con `//`
  (función `enlaceInterno`); si no, se usa el enlace por defecto.

## Bloque 7 — Guardar la música no borra lo que el cliente agregó desde otro lado
`saveListaMusica` (`src/app/actions/fiesta/portal.actions.ts` ~1267-1280) reemplaza `listaMusicaPortal` entera con la copia
que abrió la pantalla (`src/components/panels/portal--musica.tsx` ~52 y ~72). Si mientras tanto se agregó una canción
desde el portal principal (`addClientMusicSuggestion`, ~1305), se pierde y el cartel dice "enviada al DJ".
- Dentro del mutador, juntá por lista (imprescindibles, siEsPosible, prohibidas…) lo que hay en `fiesta.listaMusicaPortal`
  con lo que manda la pantalla, sin repetir (función `juntarListaMusica`). Lo que la pantalla sacó a propósito se saca:
  mandá desde la pantalla también lo que se quitó (`quitadas`).

## Barrido en toda la app
- **Pregunta 387** (el mismo conteo con dos reglas): buscá en `src/` las sumas de personal que no usan las funciones de
  `personal-por-invitados.ts`.
- **Pregunta 388** (un número inventado cuando falta el dato): buscá `|| 100`, `|| 50` y parecidos en `src/app/actions/`
  y `src/lib/` sobre invitados, montos o cantidades que dice una persona.
- **Pregunta 389** (una fecha con hora en Greenwich leída por sus primeros 10 caracteres): buscá `.slice(0, 10)` y
  `match(/^(\d{4})-(\d{2})-(\d{2})/)` sobre campos que se guardan con `toISOString()`. Plata: listalo, lo revisa Claude.
- **Pregunta 390** (una lectura que filtra por un permiso general y no por dueño del dato): buscá `listMultiAgent` y las
  lecturas de `src/app/actions/` que piden `requirePermisoAlguno` y devuelven datos de varias áreas.
- **Pregunta 391** (un aviso o enlace armado con un `href` que manda el que llama): buscá `href: input.href` en
  `src/app/actions/`.
- **Pregunta 392** (guardar una lista entera con la copia de la pantalla cuando otro camino le agrega cosas): buscá en
  `src/app/actions/` los mutadores que hacen `campo: { ...loQueMandaLaPantalla` sin leer el campo de la fiesta.
- **Pregunta 365**, caso nuevo: la tarea de métricas del bloque 4.

## Qué tiene que comprobar cada prueba
- `src/__tests__/cuantos-somos-cuenta-los-mozos.test.ts`: 100 invitados → `personalRecomendado` da lo mismo que la lista
  de vacantes (13).
- `src/__tests__/la-fecha-de-firma-es-de-uruguay.test.ts`: `fechaFirma = "2026-12-05T01:30:00.000Z"` → el contrato dice
  "4 de diciembre de 2026".
- `src/__tests__/cada-uno-lee-su-asistente.test.ts`: con permiso de operador y sin CONTABILIDAD → `getChatsMultiagente`
  no devuelve chats del agente contable; un `href` "https://otro.com" queda en el enlace por defecto.
- `src/__tests__/la-musica-no-se-pierde.test.ts`: lista con "Queen", se agrega "Abba" con `addClientMusicSuggestion`,
  después `saveListaMusica` con "Queen" y "Dua Lipa" → quedan las tres.

```comprobar
usa: mozosPorInvitados en src/lib/fiesta/personal-por-invitados.ts
usa: mozosPorInvitados en src/app/actions/fiesta.actions.ts
usa: invitadosDichos en src/app/actions/asistente-virtual.ts
usa: diaDeFirmaEnUruguay en src/lib/contract-template.ts
usa: intentarAdquirirLock en src/app/api/cron/metricas-de-redes/route.ts
usa: agentesQuePuedeVer en src/app/actions/multiagent.ts
usa: enlaceInterno en src/app/actions/multiagent.ts
usa: juntarListaMusica en src/app/actions/fiesta/portal.actions.ts
usa: quitadas en src/components/panels/portal--musica.tsx
prueba: src/__tests__/cuantos-somos-cuenta-los-mozos.test.ts
prueba: src/__tests__/la-fecha-de-firma-es-de-uruguay.test.ts
prueba: src/__tests__/cada-uno-lee-su-asistente.test.ts
prueba: src/__tests__/la-musica-no-se-pierde.test.ts
```

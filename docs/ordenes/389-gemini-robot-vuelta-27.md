# Orden 389 — Robot, vuelta 27 (3/12/2026): guardar la fiesta con la lectura caída, cola de impresión y recordatorios

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 388** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques
1, 2 y 5 tocan plata o permisos: los revisa Claude línea por línea.

## Bloque 1 — Guardar una fiesta con la lectura caída no la pisa entera
`src/lib/fiesta/get-fiesta-raw.ts` (~49-54): `readData(activePath, null)` con la lectura fallida devuelve `null` (un
`null` no puede llevar la marca de lectura fallida) y el `catch (e) {}` también: "no se pudo leer" se confunde con
"no existe". `saveFiesta` (`src/app/actions/fiesta/fiesta.actions.ts` ~330-336) toma ese `null` como alta nueva y
(~487) escribe la copia entera de la pantalla: un cobro de cuota o un pago hecho en el medio vuelve a pendiente, y la
pantalla dice "guardado".
- `getFiestaByIdRaw` usa `readDataConDetalle` (`src/lib/data-service.ts`) y devuelve `{ fiesta, lecturaFallida }` en
  una función nueva `leerFiestaParaGuardar` (dejá la vieja para los otros llamadores).
- `saveFiesta`: si la lectura falló, **no escribe** y devuelve "No se pudo leer la fiesta para guardar. Probá de nuevo."
  Sólo una fiesta que de verdad no existe se crea.

## Bloque 2 — El sueldo no se copia de otro rol de la misma persona
`src/lib/fiesta/recortar-para-afuera.ts` (~217-219): para quien no tiene SUELDOS, el sueldo de cada fila sale de lo
guardado buscando por persona **y** rol, pero si no lo encuentra cae a `porPersona.get(p.empleadoId)`: una fila nueva
de Ana en Cocina hereda el sueldo de Ana como Mozo. Sacá el respaldo por persona sola: fila nueva sin coincidencia
exacta, sueldo 0 (igual que `updatePersonal` en `src/app/actions/fiesta/personal.actions.ts` ~46-47).

## Bloque 3 — La cola de impresión no le muestra al invitado los pedidos de otros
`src/app/actions/social-gallery.ts`, `getMyMobilePrintRequests` (~1453-1467): sin filtro devuelve la cola entera con
`requestedBy`, `authorName`, `guestId` e `imageUrl` de todos, y la pantalla del invitado
(`src/app/evento/social/[fiestaId]/page.tsx` ~423) la pide así. Sin filtro, devolvé sólo `postId`, `ticketNumber` y
`status` de cada pedido (tipo nuevo `TurnoDeImpresion`), que es lo que usa esa pantalla. Con filtro, como hoy.

## Bloque 4 — El recordatorio de la fiesta lleva el enlace que abre
`src/lib/invitaciones/recordatorio-invitados.ts`:
- ~52: el enlace no lleva `?token=`, y la invitación (`src/app/invitacion/[fiestaId]/invitado/[guestId]/page.tsx`
  ~245) dice "Enlace invalido". Armalo igual que `src/lib/invitaciones/recordatorio-no-abiertas.ts` (~298), con
  `inv.guestAccessToken`; si el invitado no tiene token, no se prepara su mensaje.
- ~49-50: `horaInicio || '21:00'` y `nombreLugar || 'Salón de Eventos'` inventan datos. Si falta la hora o el lugar,
  no se prepara el mensaje y se deja un aviso al equipo ("Falta la hora o el lugar de <fiesta>").

## Bloque 5 — La barra no acepta "sin alcohol" de un trago que no lo tiene
`src/app/actions/fiesta/barra-tecnologica.actions.ts` (~862-872 invitado, ~1026-1038 barman): con `version` explícita
se usa tal cual. Si es `'sin_alcohol'` y el trago no tiene `recetaIngredientesSinAlcohol` con ingredientes, devolvé
"Ese trago no tiene versión sin alcohol". Y en el control de "se terminó un ingrediente" (~489-492 y ~405-409):
`Number(null)` da 0; como dice el comentario de ~488, un insumo sin stock cargado (`null`/`undefined`) no frena.

## Barrido en toda la app
- **Pregunta 273** (`null` como valor por omisión de una lectura: la falla no se puede distinguir de "no existe"):
  buscá `readData<[^>]*\| null>\([^,]+, null\)` en `src/`. Cada uno que después **escriba** o cree algo: pasarlo a
  `readDataConDetalle`. Listalos en la propuesta; lo de plata lo revisa Claude.
- **Pregunta 274** (una respuesta pública que devuelve los datos de otros porque falta el filtro): buscá en
  `src/app/actions/` las funciones sin sesión que hacen `return queue`, `return lista`, `return all` cuando no llega
  el filtro. Listalas.
- **Pregunta 275** (un enlace al invitado armado a mano sin su token): buscá `portal-invitado/` e `invitado/` armados
  con template en `src/lib/` y `src/app/actions/` y mirá que lleven `token=`.

## Qué tiene que comprobar cada prueba
- `src/__tests__/guardar-la-fiesta-con-la-lectura-caida.test.ts`: con la lectura fallida, `saveFiesta` no escribe.
- `src/__tests__/el-sueldo-no-se-copia-de-otro-rol.test.ts`: Ana Mozo $3000 + fila nueva de Ana Cocina sin SUELDOS → 0.
- `src/__tests__/la-cola-de-impresion-sin-nombres.test.ts`: sin filtro, ningún pedido trae `requestedBy` ni `guestId`.
- `src/__tests__/el-recordatorio-abre-la-invitacion.test.ts`: el enlace lleva `token=`; sin hora no se prepara.

```comprobar
usa: leerFiestaParaGuardar en src/app/actions/fiesta/fiesta.actions.ts
usa: No se pudo leer la fiesta para guardar en src/app/actions/fiesta/fiesta.actions.ts
no-usa: ?? porPersona.get(p.empleadoId) en src/lib/fiesta/recortar-para-afuera.ts
usa: TurnoDeImpresion en src/app/actions/social-gallery.ts
usa: guestAccessToken en src/lib/invitaciones/recordatorio-invitados.ts
no-usa: 'Salón de Eventos' en src/lib/invitaciones/recordatorio-invitados.ts
usa: no tiene versión sin alcohol en src/app/actions/fiesta/barra-tecnologica.actions.ts
prueba: src/__tests__/guardar-la-fiesta-con-la-lectura-caida.test.ts
prueba: src/__tests__/el-sueldo-no-se-copia-de-otro-rol.test.ts
prueba: src/__tests__/la-cola-de-impresion-sin-nombres.test.ts
prueba: src/__tests__/el-recordatorio-abre-la-invitacion.test.ts
```

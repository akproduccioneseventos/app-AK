# Orden 420 — Robot, vuelta 58 (4/12/2026): el celíaco que se borra al editar, la configuración de fiestas ajenas, el correo de otro empleado, el pedido sin señal que se tira, y avisos que dicen "listo" o salen dos veces

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 419** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 a
3 son comida y permisos: los revisa Claude línea por línea.

## Bloque 1 — Editar un invitado no le borra la marca de celíaco (PRIMERO)
`updateInvitado` (`src/app/actions/fiesta/invitados.actions.ts` ~150-152): `isCeliac` sale de `dietaryRestriction ===
'Celiaco'` siempre que llegue `dietaryRestriction`, y la ficha (`src/components/fiestas/panels/invitados.tsx` ~769, valor
por defecto 'Ninguna') lo manda siempre: el interruptor "Celíaco" (~790) se ignora. Ana, "Vegetariano" + celíaca, cambia
de mesa 4 a 7 → queda sin celíaco y la hoja de cocina cuenta 0. Regla (función `celiacoDelFormulario`): si el formulario
trae `isCeliac`, manda ese; si no, `dietaryRestriction === 'Celiaco'` lo prende; si no llega ninguno, queda el guardado.
Nunca lo apaga una restricción distinta.

## Bloque 2 — La configuración de una fiesta la cambia sólo su equipo
`updateConfiguracion` (`src/app/actions/fiesta/configuracion.actions.ts` ~51-53) pide sólo `requireAppSession()` y
reescribe `configuracion` entera (fecha, invitados, `presupuestoEstimado`, `clienteId`) de **cualquier** fiesta: el personal
de otra fiesta la puede cambiar. Que pida lo mismo que `updateFiestaPartial` (`src/app/actions/fiesta/fiesta.actions.ts`
~562-564): sesión y `esEquipoParaFiesta(fiestaId)`, más `ORGANIZACION`. Lo llaman `src/components/panels/fiesta--logistica.tsx`,
`src/components/fiestas/panels/carteleria.tsx` y `src/components/fiestas/panels/configuracion.tsx`: no cambian.

## Bloque 3 — Nadie se pone el correo de ingreso de otro empleado
`saveEmpleado` (`src/app/actions/empleados.ts` ~56 y ~93-95) guarda `googleWorkspaceEmail` con sólo `ORGANIZACION`, y
`src/lib/auth/event-access.ts` (~31-40) y `src/lib/auth/equipo-de-la-fiesta.ts` (~38-39) reconocen al empleado por ese
correo: un operador pone su propio correo en la ficha de un mozo asignado a otra fiesta y entra a esa fiesta. Cambiar
`email` o `googleWorkspaceEmail` de una ficha pide `ADMINISTRACION`; y el correo no puede estar ya en otra ficha
(función `correoDeIngresoUnico`, error "Ese correo ya es de otra persona del equipo").

## Bloque 4 — Un pedido de barra sin señal no se tira por un tropiezo del servidor
`src/app/evento/barra/[fiestaId]/page.tsx` (~667-675) da por "rechazo definitivo" todo error cuyo texto no diga red,
timeout, etc.: "No se pudo registrar el pedido. Proba de nuevo en un momento."
(`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~989) y "No se pudo crear el pedido." (~1007) tiran el pedido y el
invitado lee "no llegó: elegí otro" (si sí llegó, son dos tragos). Que la acción devuelva `rechazoDefinitivo: true` sólo
cuando es de verdad (agotado, barra cerrada, invitado no autorizado, menor) y la pantalla descarte sólo con esa marca; lo
demás queda en la cola y se reintenta.

## Bloque 5 — Los botones del barman no quedan trabados
`handleQuickOrder` (`src/app/evento/barra/[fiestaId]/barman/page.tsx` ~168-184): si `createBarmanManualOrder` tira error
(señal cortada), `setUpdatingId(null)` no corre y ningún trago rápido responde hasta recargar. Pasalo a
`try { … } catch { toast('Sin conexión: probá de nuevo') } finally { setUpdatingId(null) }` en una función
`soltarBotonesDelBarman`.

## Bloque 6 — "Listo, todos revisados" no se dice si una red no se leyó
`src/lib/social-media/comments-backfill.ts` (~606-608) anota el error por red (no conectada, sin token) y el resumen
(~1486-1488) devuelve `success: true` igual; `src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx` (~458)
dice "Listo: 0 comentarios nuevos, todos revisados". Que el resumen devuelva `redesSinLeer: ['facebook', …]` y la pantalla
diga "Listo, pero no se pudo leer: Facebook (no conectada)".

## Bloque 7 — Dos chicos
- `src/app/api/cron/asistente-proactivo/route.ts` (~349-353) manda un aviso al celular de todo el equipo y enseguida
  `avisarAlDuenio` (~362; `src/lib/asistente/avisar-al-duenio.ts` ~231-238) manda otro por la misma propuesta. Que salga
  uno solo: sacá el de la ruta cuando `avisarAlDuenio` tiene el aviso al celular prendido (función
  `unSoloAvisoAlCelular`).
- `src/app/actions/social-media.ts` (~60 y ~68): "se envio" → "se envió".

## Barrido en toda la app
- **Pregunta 372** (un dato que el formulario manda siempre con un valor por defecto, y el servidor lo usa para pisar
  otro campo que la persona sí eligió): buscá en `src/app/actions/` los `!== undefined ?` que derivan un campo de otro.
  Comida: listalo, lo revisa Claude.
- **Pregunta 373** (una acción de una fiesta que pide sólo sesión y no que sea del equipo de esa fiesta): buscá en
  `src/app/actions/fiesta/` las funciones con `requireAppSession()` y sin `esEquipoParaFiesta` ni `requireEventPermission`.
  Permisos: listalo, lo revisa Claude.
- **Pregunta 374** (un campo que sirve para reconocer a alguien y que otro puede editar): buscá qué campos de la ficha de
  empleado leen `event-access.ts` y `equipo-de-la-fiesta.ts`, y quién puede guardarlos. Permisos: listalo, lo revisa
  Claude.
- **Pregunta 375** (una cola sin señal que descarta según el texto del error): buscá `dequeueOfflineAction(` en `src/app/`
  y mirá qué decide el descarte.
- **Pregunta 362**, caso nuevo: el barman. **Pregunta 350**, caso nuevo: los comentarios. **Pregunta 365**, caso nuevo: el
  aviso doble.

## Qué tiene que comprobar cada prueba
- `src/__tests__/editar-un-invitado-no-borra-el-celiaco.test.ts`: "Vegetariano" + `isCeliac: true`, se cambia la mesa →
  sigue `isCeliac: true`.
- `src/__tests__/la-configuracion-la-cambia-su-equipo.test.ts`: sesión de alguien que no es del equipo de la fiesta →
  error y no se escribe.
- `src/__tests__/nadie-se-pone-el-correo-de-otro.test.ts`: con `ORGANIZACION` sin `ADMINISTRACION`, cambiar
  `googleWorkspaceEmail` → error; con un correo que ya tiene otra ficha → error.
- `src/__tests__/el-pedido-sin-senal-no-se-tira.test.ts`: respuesta "No se pudo registrar el pedido…" sin
  `rechazoDefinitivo` → el pedido sigue en la cola.

```comprobar
usa: celiacoDelFormulario en src/app/actions/fiesta/invitados.actions.ts
usa: esEquipoParaFiesta en src/app/actions/fiesta/configuracion.actions.ts
usa: correoDeIngresoUnico en src/app/actions/empleados.ts
usa: rechazoDefinitivo en src/app/actions/fiesta/barra-tecnologica.actions.ts
usa: rechazoDefinitivo en src/app/evento/barra/[fiestaId]/page.tsx
usa: soltarBotonesDelBarman en src/app/evento/barra/[fiestaId]/barman/page.tsx
usa: redesSinLeer en src/lib/social-media/comments-backfill.ts
usa: redesSinLeer en src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx
no-usa: se envio, falta que en src/app/actions/social-media.ts
usa: unSoloAvisoAlCelular en src/app/api/cron/asistente-proactivo/route.ts
prueba: src/__tests__/editar-un-invitado-no-borra-el-celiaco.test.ts
prueba: src/__tests__/la-configuracion-la-cambia-su-equipo.test.ts
prueba: src/__tests__/nadie-se-pone-el-correo-de-otro.test.ts
prueba: src/__tests__/el-pedido-sin-senal-no-se-tira.test.ts
```

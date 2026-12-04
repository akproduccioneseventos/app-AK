# Orden 423 — Robot, vuelta 60 (4/12/2026): los recibos de sueldo en archivos públicos, los chicos que pasan a adultos, los botones de las tareas automáticas, el recontacto que puede salir dos veces y los botones del buzón

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 422** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y
2 son quién ve qué y comida: los revisa Claude línea por línea.

## Bloque 1 — El recibo de sueldo firmado no queda en un archivo público (PRIMERO)
`src/app/(app)/empleados/[id]/historial/page.tsx` (~244-247) sube el recibo firmado (con el monto) con
`uploadPublicPageAsset`, que lo guarda en `public-page-assets/personal-recibos/<empleadoId>/…` con `isPublic = true`
(`src/app/actions/fiesta/assets.actions.ts` ~55-58): cualquiera con la dirección lo abre sin entrar a la app.
- Acción nueva `subirReciboFirmado(formData)` en `src/app/actions/recibos-personal.ts`: pide `SUELDOS`, guarda en
  `recibos-sueldo/<empleadoId>/…` **privado** (`uploadToStorage(..., false)`) y devuelve la dirección privada. Esa carpeta ya
  pide `SUELDOS` en `src/app/api/storage/signed-url/route.ts` (`SUELDOS_PREFIXES`). La pantalla la usa en lugar de
  `uploadPublicPageAsset`, y para mostrarlo pide la dirección firmada como los otros documentos privados.
- Los recibos ya subidos quedan donde están (no se borra nada); la orden sólo cambia los nuevos.

## Bloque 2 — Confirmar por nombre no pasa los chicos a adultos
`src/app/invitacion/[fiestaId]/invitacion-publica-client.tsx` (~329 y ~372) manda `kidsCount: 0` aunque nadie haya tocado
"Niños", y `submitPublicRsvp` (`src/app/actions/fiesta/invitados.actions.ts` ~489-491 y ~519-521) lo toma como dato y pisa
los chicos que ya tenía el invitado: "Lucas Pérez", 2 chicos cargados por planilla, se confirma por nombre sin tocar
"Niños" → queda 2 adultos y la cocina prepara menú de adulto. Si el campo no se tocó, se manda `undefined` (estado
`ninosTocado`); si se tocó, el número que eligió. No cambies el enlace personal (`rsvp/page.tsx`), que ya no lo manda.

## Bloque 3 — Los botones de las tareas automáticas hacen lo que dicen
- "Ejecutar ahora" (`src/components/settings/panels/tareas-automaticas.tsx` ~542-552) aparece en todas las tareas, pero
  `src/app/actions/tareas-automaticas.actions.ts` (~60-149) maneja cuatro y a las otras ocho les contesta "Tarea no
  reconocida.". Una lista `TAREAS_CON_BOTON` (en `src/lib/automatico/tareas-automaticas.ts`, no en el archivo `'use
  server'`) con los ids que tienen camino; el botón aparece sólo para esas. Las demás muestran "Corre sola" sin botón.
- "Poner al día" (~118-127) dice "Todas … están al día" aunque `res.errores` traiga fallas o la cuenta no sea de
  administración (~46 de la acción devuelve listas vacías). Que muestre los errores en rojo cuando hay, y "Esto lo hace
  sólo el dueño" si no tiene permiso (la acción devuelve `sinPermiso: true`).

## Bloque 4 — El recontacto no manda dos veces si falla la marca
`src/lib/marketing/recontacto-automatico.ts` (~128-140): manda los WhatsApp y después marca uno por uno sin atrapar el
error; si la primera marca falla, los demás quedan sin marcar y a las 6 horas les vuelve a llegar el mismo mensaje. Cada
marca va en su propio `try/catch`, y los que no se pudieron marcar se devuelven en `noSePudoMarcar` y quedan afuera de
la próxima corrida hasta que se marquen (se anotan en un archivo chico de pendientes de marca).

## Bloque 5 — Los botones del buzón se tocan bien en el celular
`src/app/evento/buzon/[fiestaId]/page.tsx` (~1549, ~1584, ~1695, ~1851): "Sacar de nuevo", "Elegir otra" y los dos de
volver a grabar miden unos 34 px. Sumales `min-h-10` (sin cambiar texto ni diseño).

## Barrido en toda la app
- **Pregunta 380** (un archivo con plata o datos de personas subido con la acción de archivos públicos): buscá
  `uploadPublicPageAsset(` y `uploadToStorage(` con `true` en `src/app/` y mirá qué se sube. Permisos: listalo, lo revisa
  Claude.
- **Pregunta 381** (un botón que aparece para todos los elementos de una lista y una acción que maneja algunos):
  buscá `no reconocid` y `default: return { success: false` en `src/app/actions/`.
- **Pregunta 382** (un "todo al día" que mira sólo lo que corrió y no los errores): buscá "al día" en
  `src/components/settings/` y mirá si se lee `errores`.
- **Pregunta 372**, caso nuevo: los chicos del formulario público. **Pregunta 263**, caso nuevo: el recontacto.
  **Pregunta 280**, caso nuevo: el buzón.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-recibo-de-sueldo-no-es-publico.test.ts`: `subirReciboFirmado` sin `SUELDOS` → error; con `SUELDOS` →
  `uploadToStorage` llamado con `false` y en `recibos-sueldo/`.
- `src/__tests__/confirmar-por-nombre-no-pisa-los-chicos.test.ts`: invitado con 2 chicos, confirmación sin `kidsCount` →
  siguen 2 chicos.
- `src/__tests__/el-recontacto-no-repite-si-falla-la-marca.test.ts`: la primera marca tira error → los otros dos quedan
  marcados y el primero en `noSePudoMarcar`.

```comprobar
usa: subirReciboFirmado en src/app/actions/recibos-personal.ts
no-usa: uploadPublicPageAsset en src/app/(app)/empleados/[id]/historial/page.tsx
usa: ninosTocado en src/app/invitacion/[fiestaId]/invitacion-publica-client.tsx
usa: TAREAS_CON_BOTON en src/components/settings/panels/tareas-automaticas.tsx
usa: sinPermiso en src/app/actions/tareas-automaticas.actions.ts
usa: noSePudoMarcar en src/lib/marketing/recontacto-automatico.ts
no-usa: className="flex items-center gap-1.5 px-3 py-2 bg-destructive/10 en src/app/evento/buzon/[fiestaId]/page.tsx
prueba: src/__tests__/el-recibo-de-sueldo-no-es-publico.test.ts
prueba: src/__tests__/confirmar-por-nombre-no-pisa-los-chicos.test.ts
prueba: src/__tests__/el-recontacto-no-repite-si-falla-la-marca.test.ts
```

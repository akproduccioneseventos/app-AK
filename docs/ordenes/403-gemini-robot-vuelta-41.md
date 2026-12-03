# Orden 403 — Robot, vuelta 41 (3/12/2026): duplicar una fiesta, fotos de otra fiesta, el Laboratorio que no hace nada y el recordatorio por correo

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 402** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y
2 tocan quién ve qué: los revisa Claude línea por línea.

## Bloque 1 — Duplicar una fiesta no copia el enlace, la clave del portal ni la gente (PRIMERO)
`duplicateFiesta` (`src/app/actions/fiesta/fiesta.actions.ts` ~1791-1809) copia `...original` y sólo cambia id, nombre,
presupuesto, facturas y pagos. La copia se lleva `invitacionSlug` (el control de enlace único está sólo en
`updateInvitacionSlug`, ~858-860, y `getFiestaBySlug`, ~841, devuelve la primera que encuentra): un invitado de "ana-15"
puede caer en la copia y confirmar ahí. También se lleva la clave del portal del cliente, los invitados con sus
credenciales y el personal.
- La copia va sin `invitacionSlug`, sin `clientPortalSettings.accessKey`, sin `invitados`, sin `personalAsignado` y sin
  `contratoFirmaInfo` ni `firmaDigitalConstancia` (función `loQueNoSeCopia`), como ya hace "copiar configuración"
  (`copiar-configuracion-no-copia-personas.test.ts`).
- Antes de leer el original, `requireEventPermission(fiestaId, [ORGANIZACION])`: hoy sólo pide sesión.

## Bloque 2 — Fotos de la fiesta: el álbum pide la fiesta y el "me gusta" sólo a lo aprobado
- `completarNotasAlbum` (`src/app/actions/social-gallery.ts` ~1558-1595) sólo pide sesión: cualquiera del equipo pide las
  fotos de otra fiesta con el `guestId` de cada una y gasta IA en ellas. Pasá a
  `requireEventPermission(fiestaId, [ORGANIZACION, NOCHE])`; el invitado sin sesión sigue recibiendo `[]`.
- `addLikeToPost` (~978-1003) no mira `moderationStatus` y devuelve la publicación entera (autor, `guestId`, quién la
  moderó). Si no está aprobada: "Esta foto no está disponible", sin sumar. Y la respuesta lleva sólo `id` y `likes`
  (función `soloLosMeGusta`).

## Bloque 3 — El Laboratorio de módulos no promete lo que no hace
`src/components/settings/panels/feature-flags.tsx` (~95-118) prende y apaga módulos y dice "El módulo fue desactivado
globalmente", pero `isModuleEnabled` y `getEnabledModulesForEvent` (`src/app/actions/feature-flags.ts` ~163 y ~192) no los
llama ninguna pantalla: apagar "Muro en Vivo" no apaga nada. Regla del 28/8: un control que no cambia nada se engancha o
se saca. **Se saca de Ajustes**: sacá la entrada "Laboratorio Experimental" de `src/components/main-nav.tsx` (~359) y de
`src/app/(app)/settings/page.tsx` (~261 y ~382); el panel y sus acciones quedan en el código. Corré `npm run mapa:generar`. No se toca ninguna pantalla de los módulos.

## Bloque 4 — El recordatorio a los confirmados no se olvida de los que dejaron correo
`src/lib/invitaciones/recordatorio-invitados.ts` (~44-45) saca los dígitos del contacto: un correo sin números se saltea en
silencio y uno con números (`maria2020@gmail.com`) se guarda como teléfono (~61). Si el contacto tiene `@`, se prepara como
correo en la bandeja (como `src/lib/invitaciones/recordatorio-no-abiertas.ts` ~306, función `esCorreo`), con el mismo
`manual_click`: no sale solo. Los que no tienen ni celular ni correo se cuentan en `omitidos` y aparecen en el resultado.

## Barrido en toda la app
- **Pregunta 314** (una copia que se lleva lo que tiene que ser único o personal): buscá `...original,` y `duplicate` en
  `src/app/actions/` y mirá qué campos únicos (enlaces, claves, credenciales) arrastran.
- **Pregunta 315** (un interruptor de Ajustes cuya función de lectura no la llama nadie): por cada `get…Settings`/`is…Enabled`
  de `src/app/actions/`, contá quién lo llama fuera de su panel.
- **Pregunta 316** (un contacto que se limpia a dígitos sin mirar si es un correo): buscá `.replace(/\D/g, '')` sobre
  `contacto` en `src/lib/` y `src/app/actions/`.
- **Pregunta 295**, casos nuevos: `completarNotasAlbum` y `duplicateFiesta`.

## Qué tiene que comprobar cada prueba
- `src/__tests__/duplicar-no-copia-lo-unico.test.ts`: la copia sale sin enlace, sin clave del portal y sin invitados;
  perfil sin permiso de la fiesta → rechazado.
- `src/__tests__/el-album-pide-la-fiesta.test.ts`: operador de otra fiesta → `[]` y sin llamar a la IA; me gusta a una foto
  oculta → rechazado y sin `guestId` en la respuesta.
- `src/__tests__/el-recordatorio-ve-los-correos.test.ts`: contacto `ana.perez@gmail.com` confirmado → queda un correo en la
  bandeja; `maria2020@gmail.com` no se guarda como teléfono.

```comprobar
usa: loQueNoSeCopia en src/app/actions/fiesta/fiesta.actions.ts
usa: soloLosMeGusta en src/app/actions/social-gallery.ts
usa: Esta foto no está disponible en src/app/actions/social-gallery.ts
usa: esCorreo en src/lib/invitaciones/recordatorio-invitados.ts
no-usa: Laboratorio Experimental en src/components/main-nav.tsx
no-usa: Laboratorio Experimental en src/app/(app)/settings/page.tsx
prueba: src/__tests__/duplicar-no-copia-lo-unico.test.ts
prueba: src/__tests__/el-album-pide-la-fiesta.test.ts
prueba: src/__tests__/el-recordatorio-ve-los-correos.test.ts
```

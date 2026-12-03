# Orden 386 — Robot, vuelta 24 (3/12/2026): costos que entran sin permiso, cuotas sin copiar, tope de avisos y plazos

**Para Gemini. Va en la MISMA propuesta que las órdenes 383, 384 y 385** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques
1 a 3 tocan plata: los revisa Claude línea por línea. Nombrá `src/__tests__/el-candado-de-la-plata.test.ts`: no se toca
su lista de excepciones.

## Bloque 1 — El costo de la decoración sale del catálogo, no de lo que manda la pantalla
`src/app/actions/fiesta/decoracion.actions.ts`, `sincronizarGastosDeco` (~218-245): arma los gastos `deco_*` con el
`costoUnitario` que llega del navegador. Lo llaman `syncDecoGastosToModule` (~204, pide ORGANIZACION, que tiene la
secretaria y el operador) y `updateDecoracion` (el portal del cliente). Así alguien sin GANANCIAS, o el cliente, puede
cambiar los gastos y la ganancia de la fiesta (orden 183: los costos son de GANANCIAS).
- El servidor busca cada ítem en el catálogo de decoración (`src/app/actions/decoracion-catalogo.ts`, por el id de
  catálogo del ítem) y usa **ese** costo. Ítem que no está en el catálogo: costo 0, salvo que quien guarda tenga
  `PERMISOS.GANANCIAS` (`puede(usuario, PERMISOS.GANANCIAS)` de `src/lib/auth/perfiles.ts`), en cuyo caso vale el que
  mandó.
- Lo mismo en el camino de `mutarDecoracion` (~44, ~117-120).

## Bloque 2 — Copiar las cuotas pagadas al presupuesto no se da por hecho si falló
`src/lib/automatico/sincronizar-cuotas-pagos.ts`: `mutarPresupuesto(...).catch(() => null)` (~64) traga el error y la
marca `hecha: true` (~67) se escribe igual: esa cuota no vuelve a copiarse nunca. También si la lectura de
`fiestas.json` (~31) falló (`esLecturaFallida` de `src/lib/marca-de-lectura.ts`), hoy recorre una lista vacía y marca.
- Contá las fallas. Con una o más, o con la lectura fallida, **no** se escribe la marca y se devuelve
  `{ ejecutada: true, sincronizadas, fallidas }`; la próxima entrada lo reintenta (el id `cuota_<id>` evita duplicar).
- `src/lib/automatico/al-entrar-a-la-app.ts` (~438): si `fallidas > 0`, que quede en el registro de la tarea.

## Bloque 3 — El tope de 3 WhatsApp al dueño por día no se abre si falla la lectura
`src/lib/asistente/avisar-al-duenio.ts`, `getEnviosWhatsAppHoy` (~136-147): con la lectura fallida devuelve 0 y el tope
(~267, `if (enviosHoy >= 3)`) nunca frena; cada corrida manda otro WhatsApp (Meta cobra cada uno). Si
`esLecturaFallida`, devolvé `Infinity` (no se manda). Y si `registrarEnvioWhatsAppHoy` (~152-165) falla después de
mandar, que quede el aviso en el registro, no sólo `console.warn`.

## Bloque 4 — El historial de aceptaciones se suma adentro del turno
`src/lib/asistente/propuestas-service.ts` (~403-406): `readData` + suma + `writeData` afuera de todo turno; dos
aceptaciones juntas suman 1, y con la lectura fallida se pisa el historial con `{tipo: 1}`. Pasalo a
`mutateGenericJsonArray`/`mutarDocumento` (`src/lib/generic-json-store.ts`, tira error si la lectura falla). Mirá en
`FILE_TO_COLLECTION` (`src/lib/firebase-sync.ts`) si el archivo es colección o documento entero (error 18).

## Bloque 5 — La plantilla de bebidas no muestra costos a quien no los ve
`src/app/actions/bebidas.actions.ts`, `getBebidasMasterTemplate` (~14): sólo pide sesión y devuelve `costoUnitario`,
`costoTotal` y `proveedorHabitual`. Igual que `getMenus` de `src/app/actions/menus-catering.ts` (~168-175, con
`sinCostosMenu`): sin `INSUMOS`, `CONTABILIDAD` u `ORGANIZACION`, se devuelve la plantilla sin esos tres campos.

## Bloque 6 — "Podés cancelar hasta el X" vale todo el día X
`src/app/invitacion/[fiestaId]/rsvp/page.tsx` (~333-336) y `src/app/invitacion/[fiestaId]/invitado/[guestId]/page.tsx`
(~422-427): el plazo cierra a las 00:00 del día X y la pantalla dice "hasta el X". **El texto no se cambia**: el plazo
pasa a ser el fin del día X en Uruguay (compará `hoyEnUruguay()` <= el día X como "AAAA-MM-DD"). Y
`submitPublicRsvp` en `src/app/actions/fiesta/invitados.actions.ts` (~405) hace valer el mismo plazo en el servidor
con la misma función compartida (ponela en `src/lib/fiesta/plazo-de-cancelacion.ts`).

## Bloque 7 — Dos chicos que faltan
- `src/app/simulador-de-presupuesto/page.tsx` (~2940), botón "Ver Presupuesto": `h-9` → `h-10`.
- Llegada del personal: `src/app/actions/personal-fiestas.ts` (~72) y `src/app/actions/accesos-personal-view.ts` (~72)
  buscan la fila sólo por `empleadoId`; si la misma persona está con dos roles, marca o muestra la primera. Cuando el
  pedido trae `rolId`, buscá por `empleadoId` **y** `rolId`.

## Barrido en toda la app
- **Pregunta 267** (un costo o monto que llega del navegador y se guarda como gasto o cobro sin recalcularlo en el
  servidor): buscá en `src/app/actions/` las funciones que reciben ítems con `costoUnitario`, `precioUnitario`,
  `monto` o `importe` y los guardan en `costosItems`, `pagosCliente` o `gestionCostos`. Listalos en la propuesta; lo
  de plata lo revisa Claude.
- **Pregunta 268** (una marca de "ya se hizo" que se escribe aunque algo adentro falló): buscá `.catch(() => null)`
  o `.catch(() => {})` dentro de un `for` seguido de `writeData(` de una marca (`hecha`, `ejecutada`, `completada`) en
  `src/lib/automatico/` y `src/app/actions/`.
- **Pregunta 258** (lectura que falla mostrada como cero) se suma `getEnviosWhatsAppHoy`: buscá otros topes que leen
  un contador con `readData` y no miran `esLecturaFallida` (`cantidad`, `count`, `enviosHoy`, `usados`).
- **Pregunta 266**: el panel de ajustes del asistente (`src/components/settings/panels/asistente.tsx` ~131-143) guarda
  todo lo que leyó al abrir, y `WhatsAppProspectosCrmCard` escribe lo mismo: que mande sólo lo que cambió.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-costo-de-la-decoracion-sale-del-catalogo.test.ts`: con sesión de secretaria, mandar un ítem del
  catálogo con `costoUnitario: 50000` guarda el costo del catálogo; un ítem fuera del catálogo guarda 0.
- `src/__tests__/las-cuotas-se-copian-o-se-reintentan.test.ts`: con `mutarPresupuesto` fallando una vez, no se escribe
  la marca; la segunda corrida copia la cuota una sola vez.
- `src/__tests__/el-tope-de-avisos-no-se-abre.test.ts`: con la lectura del contador fallida, no se manda el WhatsApp.
- `src/__tests__/la-plantilla-de-bebidas-sin-costos.test.ts`: perfil `personal` → sin `costoUnitario`.
- `src/__tests__/el-plazo-de-cancelacion-incluye-el-dia.test.ts`: fiesta 14/3/2027, el 7/3 a las 20:00 (Uruguay) se
  puede cancelar y el 8/3 no, en la pantalla y en `submitPublicRsvp`.

```comprobar
usa: GANANCIAS en src/app/actions/fiesta/decoracion.actions.ts
usa: fallidas en src/lib/automatico/sincronizar-cuotas-pagos.ts
usa: esLecturaFallida en src/lib/asistente/avisar-al-duenio.ts
no-usa: await writeData(HISTORIAL_ACEPTACIONES_FILE en src/lib/asistente/propuestas-service.ts
usa: sinCostos en src/app/actions/bebidas.actions.ts
archivo: src/lib/fiesta/plazo-de-cancelacion.ts
usa: plazo-de-cancelacion en src/app/invitacion/[fiestaId]/rsvp/page.tsx
usa: plazo-de-cancelacion en src/app/invitacion/[fiestaId]/invitado/[guestId]/page.tsx
usa: plazo-de-cancelacion en src/app/actions/fiesta/invitados.actions.ts
usa: rolId en src/app/actions/personal-fiestas.ts
usa: rolId en src/app/actions/accesos-personal-view.ts
prueba: src/__tests__/el-costo-de-la-decoracion-sale-del-catalogo.test.ts
prueba: src/__tests__/las-cuotas-se-copian-o-se-reintentan.test.ts
prueba: src/__tests__/el-tope-de-avisos-no-se-abre.test.ts
prueba: src/__tests__/la-plantilla-de-bebidas-sin-costos.test.ts
prueba: src/__tests__/el-plazo-de-cancelacion-incluye-el-dia.test.ts
```

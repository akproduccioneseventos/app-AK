# Orden 390 — Robot, vuelta 28 (3/12/2026): vencimientos de cuotas, sueldo del rol, recontacto, notas del cliente y el portal

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 389** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques
1, 2 y 4 tocan plata o permisos: los revisa Claude línea por línea.

## Bloque 1 — El aviso de cuota mira el día correcto
`src/app/actions/invoices.ts`, `parseDateStringLocal` (~1000-1006) arma la fecha a medianoche de Greenwich y
`src/lib/cobros/escaneo-recordatorios.ts` (~104) le pasa encima `aMedianoche` (~47-50), que le resta 3 horas: el
vencimiento queda un día antes. Una cuota que vence el 15/12 figura "vencida" el mismo 15, y el aviso de "por vencer"
sale un día antes. El vencimiento "AAAA-MM-DD" se toma como día de calendario, sin pasar por `aMedianoche` (que es
para instantes): la cuenta de días va en una función `diasDeCalendario(hoy, vencimiento)`. La prueba `src/__tests__/recordatorios-de-pago.test.ts` (~43-45) usa otra `leerFecha`: que use la real.

## Bloque 2 — El sueldo del rol también en el gráfico y en la invitación del calendario
Las pantallas de recibos (`src/components/panels/personal--recibos.tsx` ~122), los reportes
(`src/app/actions/reportes.ts` ~88) y los costos (`src/app/actions/fiesta/costos.actions.ts` ~72) usan
`resolverSueldoDelRol` (`src/lib/fiesta/sueldo-del-rol.ts`): sueldo del evento y, si es 0, el del rol. Dos lugares leen
`eventSalary` crudo:
- `src/app/actions/analytics.ts` (~387-388): el gráfico de eficiencia da costo 0.
- `src/app/actions/google-workspace.ts` (~177) → `src/lib/google-workspace.ts` (~599, ~644): la invitación del
  calendario al empleado no dice el pago.
Los dos pasan a `resolverSueldoDelRol`. Y en `src/app/actions/recibos-personal.ts` (~150-157), la regla "un recibo
pagado tiene monto mayor a cero" se mira también cuando no llega `monto` (con el monto guardado).

## Bloque 3 — El recontacto de prospectos sale solo, como decidió el dueño
Decisión del dueño (25/9): el recontacto por WhatsApp sale solo, con interruptor en Ajustes. Hoy todos los llamados
automáticos a `runMarketingAutomation` pasan `includeRecontacto: false` (`src/app/api/cron/generate-blog-post/route.ts`
~26, `src/lib/automatico/al-entrar-a-la-app.ts` ~268, `src/app/actions/tareas-automaticas.actions.ts` ~63 y ~112), y
sólo el botón del panel lo corre.
- Tarea propia `recontacto-prospectos` en el registro de tareas automáticas (`src/lib/automatico/tareas-automaticas.ts`),
  con su ruta en `src/app/api/cron/recontacto-prospectos/route.ts`, que llama a `correrRecontactoAutomatico`. **No** va
  en `TAREAS_QUE_NO_HACEN_DANO` (`src/lib/automatico/puerta-de-las-tareas.ts`): manda mensajes, pide clave.
- En `src/lib/marketing/recontacto-automatico.ts` (~101-145): hoy manda a todos y marca después, sin candado. Usá
  `intentarAdquirirLock` (como `src/app/api/cron/publicar-programados/route.ts`) y **reservá cada prospecto antes de
  mandarle** (`recontactoReservadoAt` con `mutateDataItem`), como la pregunta 263.

## Bloque 4 — Los teléfonos del dueño y del equipo, sólo para administración
`src/app/actions/asistente-proactivo.actions.ts`: `getSettingsAsistenteAction` (~163-171) y `getBandejaAsistenteAction`
(~34-72) devuelven `numeroDuenio` y `numerosEquipo` a cualquiera con un permiso de equipo (incluye NOCHE e INSUMOS).
Sin `PERMISOS.ADMINISTRACION`, esos dos campos van vacíos en la respuesta (función `sinTelefonosDelEquipo`). Guardar ya pide ADMINISTRACION: no lo toques.

## Bloque 5 — Lo que el cliente escribe y avisa llega al equipo
- Notas del cliente: `updateClientNotes` (`src/app/actions/fiesta/portal.actions.ts` ~571-581) guarda `clientNotes` y
  avisa, pero ninguna pantalla del equipo las muestra. Mostralas en `src/components/fiestas/panels/portal-cliente.tsx`
  (recuadro "Notas del cliente", sólo lectura, con la fecha del último cambio).
- "El organizador fue notificado de tu llegada" (`src/app/portal/page.tsx` ~423): `notifyClientArrival`
  (`src/app/actions/fiesta/live.actions.ts` ~66-77) sólo cambia el estado en vivo. Que además cree un aviso con
  `createNotification` para el equipo de la fiesta.

## Bloque 6 — Lo que se cambia en el portal no deshace lo de otro
- "Lo que tenés que llevar": `updateClienteDebeLlevar` (`src/app/actions/fiesta/fiesta.actions.ts` ~2026-2031), con la
  lista entera, vuelve a agregar lo que el equipo sacó. `src/app/portal/c/[accessKey]/PublicPortalView.tsx` (~400-409)
  pasa a mandar `{ op: 'toggle', itemId }` (como `updateClientPackingList`), y la rama de lista entera ya no agrega
  ítems que no están en lo guardado.
- Mesas del cliente: `src/app/portal/mesas/mesas-del-cliente.tsx` (~428) manda el invitado entero y
  `updateInvitado` (`src/app/actions/fiesta/invitados.actions.ts` ~147) lo fusiona encima: deshace una confirmación
  hecha en el medio. El selector llama a `updateClientGuestTable` (`portal.actions.ts` ~394-407), que cambia sólo la mesa.

## Bloque 7 — Recepción manda las llegadas guardadas sin señal al abrir
`src/app/recepcion/[fiestaId]/RecepcionClient.tsx` (~31-43): la cola `recepcion_checkin` sólo se vacía con el evento
`online`. Vaciala también al montar la pantalla si hay señal (`navigator.onLine`), con una función `vaciarColaAlAbrir`.

## Bloque 8 — Dos más chicos de redes
- `src/lib/presencia-digital/publicador.ts` (~641 y ~792-800): si no se pudo mandar la vista previa al dueño (falta
  WhatsApp), el borrador queda esperando para siempre sin aviso. Que cree un aviso en la app ("No te pude mandar la
  vista previa: revisala acá") y quede esperando; **no** se publica sin que el dueño la haya podido ver.
- `src/lib/presencia-digital/guardado-diario.ts` (~51-53) y `src/app/actions/presencia-digital.ts` (~94-96): comparan
  `createdAt.startsWith(hoy)` con `createdAt` en Greenwich: el prospecto de las 22 h cae al día siguiente. Pasá el
  `createdAt` a día de Uruguay con `hoyEnUruguay(new Date(createdAt))` antes de comparar.

## Barrido en toda la app
- **Pregunta 276** (una fecha de calendario pasada dos veces por un corrimiento de hora): buscá en `src/lib/cobros/`,
  `src/app/actions/invoices.ts` y `src/lib/fiesta/` las funciones que aplican `aMedianoche`, `-3 *` o
  `HORAS_DE_DIFERENCIA` sobre algo que ya era "AAAA-MM-DD". Plata: listalo, lo revisa Claude.
- **Pregunta 277** (un dato que se guarda y nadie muestra): buscá campos que se escriben desde el portal o la
  invitación (`clientNotes`, `comentarios`, `mensaje`, `notas`) y mirá que alguna pantalla del equipo los lea.
- **Pregunta 263**, casos nuevos: el recontacto. **Pregunta 270**, casos nuevos: mesas del cliente y lista de llevar.

## Qué tiene que comprobar cada prueba
- `src/__tests__/la-cuota-vence-el-dia-que-vence.test.ts`: con `parseDateStringLocal` real, vencimiento 15/12 el
  15/12 a las 10:00 (Uruguay) → "por vencer", 0 días.
- `src/__tests__/el-sueldo-del-rol-en-todos-lados.test.ts`: asignación con `eventSalary: 0` y rol de $2.000 → el
  gráfico y la invitación dicen $2.000.
- `src/__tests__/el-recontacto-sale-solo-y-una-vez.test.ts`: la tarea manda con el interruptor prendido; dos corridas a
  la vez → un mensaje por prospecto.
- `src/__tests__/los-telefonos-del-equipo-solo-administracion.test.ts`: perfil operador → sin `numeroDuenio`.
- `src/__tests__/el-portal-no-deshace-lo-de-otro.test.ts`: el equipo quita "Hielo", el cliente marca "Vasos" → sin
  "Hielo"; el invitado confirma y el cliente cambia su mesa → sigue confirmado.

```comprobar
usa: recontacto-prospectos en src/lib/automatico/tareas-automaticas.ts
archivo: src/app/api/cron/recontacto-prospectos/route.ts
usa: recontactoReservadoAt en src/lib/marketing/recontacto-automatico.ts
usa: resolverSueldoDelRol en src/app/actions/analytics.ts
usa: resolverSueldoDelRol en src/app/actions/google-workspace.ts
usa: Notas del cliente en src/components/fiestas/panels/portal-cliente.tsx
usa: createNotification en src/app/actions/fiesta/live.actions.ts
usa: updateClientGuestTable en src/app/portal/mesas/mesas-del-cliente.tsx
usa: op: 'toggle' en src/app/portal/c/[accessKey]/PublicPortalView.tsx
usa: vaciarColaAlAbrir en src/app/recepcion/[fiestaId]/RecepcionClient.tsx
usa: No te pude mandar la vista previa en src/lib/presencia-digital/publicador.ts
usa: hoyEnUruguay(new Date(createdAt)) en src/lib/presencia-digital/guardado-diario.ts
usa: sinTelefonosDelEquipo en src/app/actions/asistente-proactivo.actions.ts
usa: diasDeCalendario en src/lib/cobros/escaneo-recordatorios.ts
prueba: src/__tests__/la-cuota-vence-el-dia-que-vence.test.ts
prueba: src/__tests__/el-sueldo-del-rol-en-todos-lados.test.ts
prueba: src/__tests__/el-recontacto-sale-solo-y-una-vez.test.ts
prueba: src/__tests__/los-telefonos-del-equipo-solo-administracion.test.ts
prueba: src/__tests__/el-portal-no-deshace-lo-de-otro.test.ts
```

# Orden 435 — Robot, vuelta 72 (5/12/2026): el buzón que no sube lo grabado sin señal, el cartel de "Publicado" que no publicó, el ojito de la clave, los momentos de la pantalla gigante, el asistente "al día" que falló, los avisos de más, la voz que gasta el cupo, el saldo del recibo, lo que ve el operador del presupuesto y el rescate del dueño

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 434** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 7, 8, 9 y
10 son plata y permisos: los revisa Claude línea por línea.

## Bloque 1 — El buzón sube lo que se grabó sin señal
`src/app/evento/buzon/[fiestaId]/page.tsx` (~1171-1193) guarda con `saveOfflineMedia` (`moduleId: 'buzon'`) y dice "se subirá
automáticamente al volver la señal", pero esa pantalla no monta `SyncStatusIndicator`
(`src/components/offline/sync-status-indicator.tsx`) ni llama `setupGlobalOfflineSync`
(`src/lib/offline/offline-sync-manager.ts` ~223), y el filtro por módulo (~32) impide que otra pantalla la vacíe. Montá
`SyncStatusIndicator` con `moduleId="buzon"` y el `fiestaId` en la pantalla del buzón.

## Bloque 2 — El cartel de redes dice lo que pasó de verdad
`src/components/social-media/NewPostDialog.tsx` (~336-372): `exitosas++` cuenta cualquier guardado y el cartel dice
"Publicado en N de M redes" aunque el estado sea "Programado", "Borrador" o "Listo para copiar". El título depende del estado
(función `tituloSegunEstado`): "Programado en N de M redes", "Guardado como borrador", "Listo para copiar"; "Publicado" sólo
con `status === 'Publicado'`.

## Bloque 3 — El ojito de la clave y los colores del portal se pueden tocar
- `src/app/login/page.tsx` (~583-591 y ~644-655) y `src/app/portal/page.tsx` (~608-615): el botón de mostrar contraseña no
  tiene tamaño (sólo el ícono de 16 px). Dale `min-h-10 min-w-10` con el ícono centrado, sin cambiar el aspecto.
- `src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx` (~2003 y ~2009): los círculos de color son `w-7 h-7`.
  Llevalos a 40 px.

## Bloque 4 — Dos momentos en la pantalla gigante a la vez no se pisan
`triggerLiveMoment` (`src/app/actions/fiesta/screen-mode.actions.ts` ~322-338) lee la fiesta y guarda
`socialGallerySettings` entero con `momentosActivos: [...existing, nuevo]`: con dos operadores a la vez uno se pierde, y un
cambio de otro ajuste del muro hecho en el medio se revierte. Agregá el momento dentro de `actualizarFiesta`, sobre lo guardado
en ese momento (función `agregarMomentoActivo`). Lo mismo en `activateMomento` (`src/app/actions/social-interactive.ts` ~746).

## Bloque 5 — El asistente que trabaja solo no figura "al día" si falló
- La entrada a la app (`src/lib/automatico/al-entrar-a-la-app.ts` ~357-362) corre sólo `ejecutarAgentesAutonomos` y marca la
  corrida de `asistente-proactivo`, aunque la tarea de verdad (`src/app/api/cron/asistente-proactivo/route.ts`) hace nueve pasos.
  Que llame la misma función que la ruta (sacala a `src/lib/asistente/correr-asistente-proactivo.ts`, función
  `correrAsistenteProactivo`).
- La ruta, cuando un paso falla (~370), llama `marcarFallo` (`src/lib/automatico/tareas-automaticas.ts` ~184) con los motivos.

## Bloque 6 — Un solo aviso al celular por corrida, y nunca en el horario de no molestar
`avisarAlDuenio` (`src/lib/asistente/avisar-al-duenio.ts` ~232-240) manda un push sin tope **antes** de mirar
`esHorarioNoMolestar` (~262), y la ruta ya mandó otro (`route.ts` ~349). Mové el chequeo de no molestar (con el horario de
Ajustes) antes de cualquier push y sacá el push de `avisarAlDuenio` cuando la ruta ya mandó el suyo (parámetro
`yaSeAvisoAlCelular`).

## Bloque 7 — La voz por WhatsApp que falla no gasta el cupo
`src/lib/asistente/whatsapp-voz.ts` (~135-150): reserva el consumo de IA y el cupo diario de voces, y si `sintetizarVozGemini` o
`convertirWavGeminiAMp3` fallan, devuelve el texto sin liberar ninguna de las dos. En ese `catch`, liberá las dos reservas
(función `devolverReservasDeVoz`).

## Bloque 8 — El recibo de la seña no ignora lo ya cobrado
`src/app/(app)/presupuestos/[id]/recibo-contrato/page.tsx` (~234): `effectiveTotalPagado = hasValidSeniaParam ?
overriddenMontoSenia : totalPagado` pisa el cálculo bueno de ~179 (`effectivePaid`). Con cobros previos de $25.000 y
`senia=5000`, imprime saldo $95.000 en vez de $75.000. Usá el mayor entre la suma de cobros confirmados y la seña
(`totalPagadoDelRecibo`), como en ~179.

## Bloque 9 — El operador no ve lo interno del presupuesto
`sinCobros` (`src/app/actions/presupuestos.ts` ~93-98), que se usa para el nivel "operativo" (~192-193 y ~275), sólo saca
cobros, seña y saldo. Sacá también `notas`, `acquisition`, `leadId`, `contractSignatureInfo`, `marketingMarkupPercent` y
`ajusteAnualPorcentaje` (función `sinLoInternoDelPresupuesto`).

## Bloque 10 — El rescate del dueño respeta el cierre y no crea cuentas repetidas
- `loginUser` con la clave de rescate (`src/app/actions/auth.ts` ~338-411): si la cuenta encontrada es de auditor o está
  cerrada (`activo === false` o `cerradoEl`), no da sesión de dueño: rechazá igual que el camino normal (~541-546), con la función `rescateRespetaElCierre`.
- `resolvePrimaryAdminSessionIdentity` (`src/app/actions/simple-auth.ts` ~312-360): si no encuentra admin válido, no crea un
  documento nuevo si ya existe uno con ese correo (aunque sea auditor): usá el `fallbackUserId` sin escribir (función
  `noCrearCuentaRepetida`).

## Barrido en toda la app
- **Pregunta 424** (algo guardado para mandar después, que ninguna pantalla manda): buscá `saveOfflineMedia(` y fijate si la
  pantalla monta la sincronización de su mismo `moduleId`.
- **Pregunta 425** (un cartel de éxito igual para estados distintos): buscá en `src/components/` los `Publicado`, `Enviado`,
  `Guardado` que no dependen del estado elegido.
- **Pregunta 426** (una tarea que se marca al día corriendo menos que su ruta): compará cada entrada de `al-entrar-a-la-app.ts`
  con la ruta de `src/app/api/cron/` de la misma tarea.
- **Pregunta 427** (un aviso que sale antes de mirar el horario de no molestar): buscá `sendPushNotification` en
  `src/lib/asistente/` y `src/lib/automatico/` antes de los chequeos de horario.
- **Pregunta 428** (una reserva que no se devuelve cuando falla lo reservado): buscá `reservarConsumoIA` y `reservarCupo` y
  mirá los `catch` posteriores. Plata: lo revisa Claude.
- **Pregunta 429** (un monto que reemplaza una suma en vez de sumarse): buscá en los recibos e impresos los `? montoX :
  total` de plata. Plata: lo revisa Claude.
- **Pregunta 430** (un recorte por perfil que saca sólo la plata y deja lo interno): buscá en `src/app/actions/` las funciones
  `sin*` que recortan para un perfil. Permisos: lo revisa Claude.
- **Pregunta 392**, caso nuevo: el bloque 4. **Pregunta 395**, caso nuevo: el bloque 10. **Pregunta 409**, casos nuevos: el
  bloque 3.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-buzon-sube-lo-guardado.test.tsx`: la pantalla del buzón monta la sincronización con `moduleId` "buzon".
- `src/__tests__/el-cartel-de-redes-dice-el-estado.test.tsx`: estado "Programado" → el título dice "Programado".
- `tests/e2e/el-ojito-de-la-clave-se-toca.spec.ts`: en 390×844, el botón "Mostrar contraseña" de /login mide 40 px o más y
  cambia el campo a texto.
- `src/__tests__/dos-momentos-a-la-vez.test.ts`: base que devuelve copias; dos `triggerLiveMoment` a la vez → quedan los dos.
- `src/__tests__/el-asistente-proactivo-registra-el-fallo.test.ts`: un paso que falla → `marcarFallo` y la tarea no queda al día.
- `src/__tests__/un-solo-aviso-y-no-de-noche.test.ts`: dos propuestas importantes → un solo push; dentro del horario → ninguno.
- `src/__tests__/la-voz-fallida-no-gasta-cupo.test.ts`: síntesis que falla → el cupo y el consumo quedan como antes.
- `src/__tests__/el-recibo-cuenta-lo-cobrado.test.tsx`: cobros $25.000 y `senia=5000` → saldo $75.000.
- `src/__tests__/el-operador-no-ve-lo-interno.test.ts`: perfil operador → sin `notas` ni `marketingMarkupPercent`.
- `src/__tests__/el-rescate-respeta-el-cierre.test.ts`: cuenta auditor cerrada + clave de rescate → sin sesión de dueño.

```comprobar
usa: SyncStatusIndicator en src/app/evento/buzon/[fiestaId]/page.tsx
usa: tituloSegunEstado en src/components/social-media/NewPostDialog.tsx
usa: min-h-10 min-w-10 en src/app/login/page.tsx
usa: min-h-10 min-w-10 en src/app/portal/page.tsx
no-usa: className={`w-7 h-7 rounded-full border-2 transition-all hover:scale-110 en src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx
usa: agregarMomentoActivo en src/app/actions/fiesta/screen-mode.actions.ts
usa: agregarMomentoActivo en src/app/actions/social-interactive.ts
usa: correrAsistenteProactivo en src/lib/automatico/al-entrar-a-la-app.ts
usa: correrAsistenteProactivo en src/app/api/cron/asistente-proactivo/route.ts
archivo: src/lib/asistente/correr-asistente-proactivo.ts
usa: yaSeAvisoAlCelular en src/lib/asistente/avisar-al-duenio.ts
usa: devolverReservasDeVoz en src/lib/asistente/whatsapp-voz.ts
usa: totalPagadoDelRecibo en src/app/(app)/presupuestos/[id]/recibo-contrato/page.tsx
usa: sinLoInternoDelPresupuesto en src/app/actions/presupuestos.ts
usa: rescateRespetaElCierre en src/app/actions/auth.ts
usa: noCrearCuentaRepetida en src/app/actions/simple-auth.ts
prueba: src/__tests__/el-buzon-sube-lo-guardado.test.tsx
prueba: src/__tests__/el-cartel-de-redes-dice-el-estado.test.tsx
prueba: tests/e2e/el-ojito-de-la-clave-se-toca.spec.ts
prueba: src/__tests__/dos-momentos-a-la-vez.test.ts
prueba: src/__tests__/el-asistente-proactivo-registra-el-fallo.test.ts
prueba: src/__tests__/un-solo-aviso-y-no-de-noche.test.ts
prueba: src/__tests__/la-voz-fallida-no-gasta-cupo.test.ts
prueba: src/__tests__/el-recibo-cuenta-lo-cobrado.test.tsx
prueba: src/__tests__/el-operador-no-ve-lo-interno.test.ts
prueba: src/__tests__/el-rescate-respeta-el-cierre.test.ts
```

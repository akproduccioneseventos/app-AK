# Orden 410 — Robot, vuelta 48 (4/12/2026): el doble toque que borra la diferencia del cierre, la transmisión del invitado, los ajustes de llegada y tareas apagadas que figuran como falla

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 409** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y
2 son stock y permisos: los revisa Claude línea por línea.

## Bloque 1 — Un doble toque en "Guardar cierre" con el mismo conteo no borra la diferencia (PRIMERO; completa la orden 396, bloque 2)
`guardarCierreDeBarra` (`src/app/actions/fiesta/barra-tecnologica.actions.ts` ~1565-1596): el chequeo de doble toque
(~1585) exige `ajustes.length > 0`. En el segundo toque el depósito ya se movió, así que el armado ve lo contado,
`ajustes` queda vacío, no se reconoce el duplicado y (~1594) se reemplaza el cierre por uno con diferencia 0.
- Ejemplo: Ron 10 en depósito, los pedidos consumieron 2 (el sistema ve 8), el barman cuenta 6. Primer guardado:
  diferencia 2, depósito en 6. Segundo toque a los 30 segundos con 6: diferencia 0 y el registro pierde las 2 botellas.
- Con la huella `claveDelConteo(filas)` de la orden 396 (lo **contado**), el chequeo es: último cierre con
  `depositoMovidoEn`, la misma huella de conteo y dentro de `VENTANA_DOBLE_TOQUE_MS` → se devuelve ese cierre **sin
  reescribir**, haya o no ajustes (función `esElMismoCierre`).

## Bloque 2 — La transmisión de un invitado no se abre a cualquiera con sesión
`isGuestAuthorizedForStream` (`src/app/actions/social-live-stream.ts` ~114-119) hace `if (await hasAppSession())
return true;`: alguien del equipo sin permiso en esa fiesta lee la transmisión (`getGuestLiveStreamStatus` ~333, con la
clave del invitado) o le agrega candidatos (`pushLiveStreamIceCandidate` ~289). Es la misma forma que la orden 371
arregló en `src/lib/auth/entertainment-token.ts`.
- Cambiá esa línea por el mismo control que `isScreenAuthorizedForStream` (~103-108): `requireEventPermission(fiestaId,
  [PERMISOS.NOCHE, PERMISOS.ORGANIZACION])` sin tirar error (función `elEquipoDeEstaFiesta`); si no, sigue probando la
  credencial del invitado como hoy.

## Bloque 3 — Los ajustes de llegada del personal no se pisan con los de fábrica
`getAjustesLlegadaPersonal` (`src/app/actions/settings.ts` ~693-699) mezcla `{ ...defaultAjustesLlegadaPersonal,
...data }`: si la lectura falló, la marca se pierde. `saveAjustesLlegadaPersonal` (~701-712) guarda `{ ...current,
...settings }`: con `llegadaConUbicacion: true` guardado, cambiar sólo la distancia con la base lenta lo apaga.
- En `saveAjustesLlegadaPersonal`, leer con `readData` directo y, si `esLecturaFallida`, `throw new Error('No se pudieron
  leer los ajustes: probá de nuevo')` sin escribir (función `ajustesLeidos`). La pantalla
  (`src/components/settings/panels/accesos-personal.tsx` ~108 y ~121) muestra ese error.

## Bloque 4 — El asistente del cliente no dice "tu sesión venció" si lo que falló fue la base
`src/app/actions/asistente-virtual.ts` (~291) contesta "Tu sesión del portal venció. Volvé a entrar." siempre que
`getFiestaForPortalSession` (`src/app/actions/fiesta/portal.actions.ts` ~344-365) devuelve `null`, y devuelve `null`
también si la lectura de la fiesta falló. Que `getFiestaForPortalSession` diga el motivo (`'sin-sesion' |
'lectura-fallida'`, función `motivoSinFiesta`) y, con la lectura fallida, el asistente diga "No pude leer tu fiesta en este
momento: probá en unos minutos".

## Bloque 5 — Una tarea apagada en Ajustes no figura como falla
`src/lib/invitaciones/recordatorio-no-abiertas.ts` (~174) devuelve `{ ...vacio, motivo: 'tarea apagada en ajustes' }` con
`corrio: false`, y `esFalla` (`src/lib/automatico/al-entrar-a-la-app.ts` ~124) lo toma como falla: con el recordatorio
apagado a propósito, cada entrada a la app anota un fallo y lo reintenta. Devolvé también `apagada: true`, y en `esFalla`,
antes de mirar `corrio`, `if (v.apagada === true) return { fallo: false }`. No cambies lo que hace la tarea encendida.

## Bloque 6 — La fecha de nacimiento del empleado no se corre un día
`src/app/(app)/empleados/[id]/editar/page.tsx` (~87): `new Date(loadedEmpleado.fechaNacimiento)` con "1990-05-10"
(como lo guarda el asistente, `src/app/actions/assistant.ts` ~1202) muestra el 9 de mayo. Usá `parseUruguayDate`
(`src/lib/utils.ts`) cuando el valor es "AAAA-MM-DD".

## Barrido en toda la app
- **Pregunta 340** (una función que devuelve lo mismo para "no tenés acceso" y "falló la lectura", y el mensaje culpa al
  usuario): buscá en `src/app/actions/` los `return null` después de un `getFiestaByIdRaw`/`readData` y mirá qué cartel
  sale.
- **Pregunta 341** (algo apagado a propósito que la tarea cuenta como falla): buscá en `src/lib/` los `return` con
  `apagad` o `desactivad` en el motivo y mirá cómo lo lee `esFalla`.
- **Pregunta 342** (un chequeo de doble toque que sólo se hace cuando hay algo para mover): buscá `length > 0 &&` junto a
  `VENTANA_` o `doble` en `src/app/actions/`. Stock y plata: listalo, lo revisa Claude.
- **Pregunta 47**, caso nuevo: la transmisión del invitado. **Pregunta 338**, caso nuevo: los ajustes de llegada (y
  `getAiAssistantSettings`, ~535-541, si tiene un guardado que mezcla). **Pregunta 264**, caso nuevo: la fecha de
  nacimiento.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-doble-toque-no-borra-la-diferencia.test.ts`: el ejemplo del bloque 1 → tras el segundo toque el
  cierre guardado sigue con diferencia 2 y el depósito en 6.
- `src/__tests__/la-transmision-pide-la-fiesta.test.ts`: sesión de otra fiesta sin credencial del invitado →
  `getGuestLiveStreamStatus` no devuelve el pedido.
- `src/__tests__/los-ajustes-de-llegada-no-se-pisan.test.ts`: lectura fallida → no se escribe y `llegadaConUbicacion`
  sigue en `true`.
- `src/__tests__/una-tarea-apagada-no-es-falla.test.ts`: recordatorio apagado → `esFalla` da `fallo: false`.

```comprobar
usa: esElMismoCierre en src/app/actions/fiesta/barra-tecnologica.actions.ts
no-usa: ajustes.length > 0 && ultimo?.depositoAjustado en src/app/actions/fiesta/barra-tecnologica.actions.ts
no-usa: if (await hasAppSession()) return true; en src/app/actions/social-live-stream.ts
usa: elEquipoDeEstaFiesta en src/app/actions/social-live-stream.ts
usa: ajustesLeidos en src/app/actions/settings.ts
usa: motivoSinFiesta en src/app/actions/fiesta/portal.actions.ts
usa: No pude leer tu fiesta en este momento en src/app/actions/asistente-virtual.ts
usa: apagada: true en src/lib/invitaciones/recordatorio-no-abiertas.ts
usa: v.apagada === true en src/lib/automatico/al-entrar-a-la-app.ts
usa: parseUruguayDate en src/app/(app)/empleados/[id]/editar/page.tsx
prueba: src/__tests__/el-doble-toque-no-borra-la-diferencia.test.ts
prueba: src/__tests__/la-transmision-pide-la-fiesta.test.ts
prueba: src/__tests__/los-ajustes-de-llegada-no-se-pisan.test.ts
prueba: src/__tests__/una-tarea-apagada-no-es-falla.test.ts
```

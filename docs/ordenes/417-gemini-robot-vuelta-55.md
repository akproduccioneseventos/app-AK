# Orden 417 — Robot, vuelta 55 (4/12/2026): el recordatorio a invitados que sale apagado, el zip que lleva la fiesta entera, los botones de "Mi cuenta" que quedan girando, los días del seguimiento y el vencimiento que no se ve

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 416** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 y
2 son lo que sale para afuera y quién ve qué: los revisa Claude línea por línea.

## Bloque 1 — Con los ajustes sin leer, el recordatorio a los invitados no sale (PRIMERO)
`getAjustesRecordatorioInvitacion` (`src/lib/invitaciones/recordatorio-no-abiertas.ts` ~43-46) lee con el valor por
defecto `activo: true` y hace `{ ...guardados, activo: guardados?.activo !== false }`: si el dueño lo apagó y la lectura
falla, la marca de lectura fallida se pierde en el `...` y la corrida (~172-175) manda WhatsApp y correo a los invitados
que no abrieron. Mirá `esLecturaFallida(guardados)` **antes** de copiarlo: si falló, devolvé `activo: false` y
`lecturaFallida: true`, y la corrida devuelve `motivo: 'no se pudieron leer los ajustes'` sin mandar nada (función
`ajustesDelRecordatorioLeidos`). Es la misma forma que la orden 412, bloque 1, en otro archivo.

## Bloque 2 — El zip del Video de Vida no lleva la fiesta entera
`src/app/api/video-vida-photos/[fiestaId]/download/route.ts` (~76-77): `const estilo = fiesta?.invitacionConfig || fiesta
|| {};`. Sin `invitacionConfig`, `estilo.json` lleva la fiesta cruda de `getFiestaById`: contrato, pagos,
`pagosProveedores` y `clientPortalSettings.accessKey` (la llave del portal del cliente), y la ruta deja bajarlo con
`NOCHE` u `ORGANIZACION` (~51). Usá `construirEstiloJson(fiesta)` (`src/lib/video-vida/estilo-video.ts` ~11), como ya
hace `src/app/api/fiestas/[fiestaId]/material-redes/route.ts` (~100). Las órdenes 273 y 275 piden `estilo.json`: no
cambies qué lleva cuando hay `invitacionConfig` más que lo que ya arma `construirEstiloJson`.

## Bloque 3 — Los botones de "Mi cuenta" no quedan girando si el servidor falla
`src/components/settings/panels/account.tsx`: `handleChangePassword` (~48-58), `handleSaveRecovery` (~63-81) y
`handleGenerateBackupCodes` (~85-96) ponen "guardando", llaman al servidor y lo apagan al final **sin** `try/finally`. Si
la llamada tira error (base caída: `src/app/actions/simple-auth.ts` ~195 no lo atrapa), el botón queda girando y no sale
ningún aviso. En los tres: `try { … } catch { toast('No se pudo guardar: probá de nuevo') } finally { set…(false) }`.

## Bloque 4 — El seguimiento de presupuestos cuenta días de Uruguay
`src/lib/automatico/parte-manana.ts` (~204): `diasDesdeEnvio` divide milisegundos por 24 horas. Un presupuesto enviado el
1/12 a las 22:00 da "hace 4 días" el 6/12 a las 9:00 y el aviso aparece recién a la noche. Contá con los días de Uruguay
(`diasHastaEnUruguay` o `hoyEnUruguay`, `src/lib/utils.ts` ~38-48), como el resto del parte.

## Bloque 5 — La lista de accesos del personal muestra cuándo vence cada enlace
`src/components/settings/panels/accesos-personal.tsx` (~267) dice "Válido para: General" y nada más, pero
`accesoVencido` (`src/lib/auth/vigencia-acceso.ts` ~21-33) corta todo enlace a los 90 días de creado si no tiene fecha
propia: el enlace general del DJ deja de andar sin aviso. **No cambies cuándo vence** (eso lo decide el dueño): mostrá
"Vence el DD/MM/AAAA" (fecha de Uruguay) y, si ya venció, "Vencido" en rojo. Sacá la cuenta de la vigencia de
`vigencia-acceso.ts` con una función nueva `fechaDeVencimientoDelAcceso(acceso)` que use `accesoVencido` y la pantalla.

## Barrido en toda la app
- **Pregunta 361** (un respaldo `|| fiesta` que, si falta una parte, manda el objeto entero para afuera): buscá en
  `src/app/api/` y `src/app/actions/` los `|| fiesta` y `|| presupuesto` que terminan en una respuesta, un archivo o un
  zip. Permisos: listalo, lo revisa Claude.
- **Pregunta 362** (un "guardando" que se prende antes de llamar al servidor y se apaga sin `finally`): buscá en
  `src/components/settings/` y `src/app/(app)/` los `setIsSaving…(true)` seguidos de `await` sin `try`.
- **Pregunta 363** (días contados de a 24 horas en vez de por día de Uruguay): buscá `/ (1000 * 60 * 60 * 24)` y
  `/ 86400000` en `src/lib/` y `src/app/` y mirá si el resultado se muestra o decide algo por día.
- **Pregunta 364** (un vencimiento automático que la pantalla no muestra): buscá `DIAS_DE_VIGENCIA` y los `vence`/`expira`
  calculados en `src/lib/` y mirá si la pantalla que lista esas cosas muestra la fecha.
- **Pregunta 346**, caso nuevo: el recordatorio de invitaciones del bloque 1.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-recordatorio-apagado-no-sale-sin-leer.test.ts`: ajustes con lectura fallida → la corrida no llama a
  ningún envío y devuelve el motivo.
- `src/__tests__/el-zip-del-video-no-lleva-la-fiesta.test.ts`: fiesta sin `invitacionConfig` con `contratoDatos` y
  `clientPortalSettings` → `estilo.json` no trae ninguno de los dos.
- `src/__tests__/accesos-muestran-el-vencimiento.test.ts`: acceso sin fecha creado el 1/12/2026 →
  `fechaDeVencimientoDelAcceso` da el 1/3/2027 y `accesoVencido` coincide.

```comprobar
usa: ajustesDelRecordatorioLeidos en src/lib/invitaciones/recordatorio-no-abiertas.ts
no-usa: fiesta?.invitacionConfig || fiesta || {} en src/app/api/video-vida-photos/[fiestaId]/download/route.ts
usa: construirEstiloJson en src/app/api/video-vida-photos/[fiestaId]/download/route.ts
usa: finally en src/components/settings/panels/account.tsx
no-usa: Math.floor((ahora.getTime() - new Date(p.timestamp).getTime()) / (1000 * 60 * 60 * 24)) en src/lib/automatico/parte-manana.ts
usa: fechaDeVencimientoDelAcceso en src/lib/auth/vigencia-acceso.ts
usa: fechaDeVencimientoDelAcceso en src/components/settings/panels/accesos-personal.tsx
prueba: src/__tests__/el-recordatorio-apagado-no-sale-sin-leer.test.ts
prueba: src/__tests__/el-zip-del-video-no-lleva-la-fiesta.test.ts
prueba: src/__tests__/accesos-muestran-el-vencimiento.test.ts
```

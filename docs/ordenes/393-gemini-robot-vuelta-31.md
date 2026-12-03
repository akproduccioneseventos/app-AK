# Orden 393 — Robot, vuelta 31 (3/12/2026): el celíaco con tilde, recordatorios sin reglas, y ajustes que no se leen

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 392** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 1 es
comida y el 2 es cobros: los revisa Claude línea por línea.

## Bloque 1 — La planilla de invitados entiende "celíaco" con tilde y más de una restricción (PRIMERO)
`src/lib/invitados/leer-planilla.ts` (~146-154): `rawDiet` se pasa a minúscula pero **no** se le sacan los acentos
(la categoría, ~136-139, sí). "Celíaco" no contiene "celiac" y entra como "Ninguna": no sale en la hoja de cocina
(`src/lib/catering/hoja-de-cocina.ts`) ni en los choques de gluten (`src/lib/catering/choques-alergias.ts`). Además los
`else if` se quedan con una sola: "Vegetariano y celiaco" pierde una de las dos.
- `rawDiet` con el mismo `.normalize('NFD').replace(/[̀-ͯ]/g, '')` que la categoría.
- Leé **todas** las que aparecen: la principal va en `dietaryRestriction` (celíaco primero, por seguridad) y
  `isCeliac: true` si aparece celíaco o "sin gluten"; las demás se agregan al texto de alergias del invitado
  (`alergiasEspecificas`). **Ojo (corregido el 3/12):** `condicionesDelInvitado` todavía no lee ese texto: lo pide la
  orden 394, bloque 5.
- La prueba `src/__tests__/la-planilla-de-invitados-se-entiende.test.ts` (~59) usa "celiaca" sin tilde: sumale
  "Celíaco", "CELÍACA" y "Vegetariano y celíaco".

## Bloque 2 — Los recordatorios de cuota no dan "al día" si no hay reglas que los preparen
`src/lib/whatsapp-automation-engine.ts` (~89-90 y ~101): sin reglas habilitadas para `pago_vencido`/`pago_por_vencer`
devuelve `{ scheduled: 0, errors: [] }`; `ejecutarEscaneoDeRecordatorios` (`src/app/actions/invoices.ts` ~1075) da
`success: true` y la tarea (`src/app/api/cron/recordatorios-de-pago/route.ts` ~37) queda "Al día" sin haber preparado
nada. Si hay avisos pendientes y ninguna regla para ese disparador, devolver un error en criollo ("Hay N cuotas para
avisar y no hay ninguna regla de WhatsApp activa para cobros: activala en Ajustes > WhatsApp") y **no** marcar corrida.
No se crea ninguna regla sola ni se manda nada.

## Bloque 3 — Los ajustes del asistente no se pisan con los de fábrica
`getAsistenteSettings` (`src/lib/asistente/avisar-al-duenio.ts` ~77-84) devuelve los de fábrica si la lectura falla, y
`src/components/settings/panels/asistente.tsx` (~110-150) los guarda encima: se pierden los números del equipo y el
interruptor de prospectos. Misma regla que la orden 388 bloque 3: la lectura trae `lecturaIncompleta`, la pantalla
avisa y apaga Guardar, y `saveAsistenteSettings` (~86-96) no escribe si no pudo leer.
- `asistentesAreas` (nombre, color y responsable de cada área, ~144) se guarda y no lo lee nadie. Enganchalo: el
  panel del asistente (`src/app/(app)/asistente/`) y los avisos (`src/lib/asistente/avisar-al-duenio.ts`) usan el
  nombre del área que puso el dueño en vez del fijo, con una función `nombreDelArea(clave)`.
- `registrarAccionAsistente` (`src/lib/asistente/que-puede-hacer-solo.ts` ~176-180) y `registrarAuditoriaEcho`
  (`src/lib/asistente/por-whatsapp.ts` ~173-179): leer, agregar y escribir afuera de un turno; con la lectura fallida
  dejan un solo registro. Pasalos a `mutateGenericJsonArray` (`src/lib/generic-json-store.ts`), con el tope de 200
  adentro.

## Bloque 4 — La cuenta regresiva de la promo llega a cero cuando termina el día
`src/components/promo/PromoCountdown.tsx` (~13): `new Date(targetDate)` con "AAAA-MM-DD" es medianoche de Greenwich
(21:00 del día anterior en Uruguay), y `getPromoActiva` (`src/app/actions/promos.ts` ~30-35) la deja activa todo ese
día. Contá contra el fin del día en Uruguay (`${fecha}T23:59:59-03:00`), con una función `finDelDiaEnUruguay`.

## Barrido en toda la app
- **Pregunta 281** (un texto que se compara sin sacarle los acentos): buscá `.toLowerCase()` seguido de
  `.includes('` o `=== '` sin `normalize('NFD')`, en `src/lib/` y `src/app/actions/`, cuando se compara contra una
  palabra que en castellano lleva tilde (celíaco, niño, vegetariano no, sí: mirá cada una). Comida y plata: listalo.
- **Pregunta 264**, casos nuevos: `new Date(targetDate)` y otros nombres; buscá `new Date(` con una variable que traiga
  "AAAA-MM-DD" en `src/components/`.
- **Pregunta 271**, caso nuevo: los ajustes del asistente.

## Qué tiene que comprobar cada prueba
- `src/__tests__/la-planilla-entiende-el-celiaco-con-tilde.test.ts`: `Ana;3;Adulto;Celíaco` → `isCeliac: true`;
  `Luis;5;Adulto;Vegetariano y celíaco` → celíaco y vegetariano los dos.
- `src/__tests__/los-recordatorios-sin-reglas-avisan.test.ts`: con una factura por vencer y sin reglas → `success:
  false` con el texto, y la tarea no se marca corrida.
- `src/__tests__/los-ajustes-del-asistente-no-se-pisan.test.ts`: con la lectura fallida, guardar no escribe.
- `src/__tests__/la-promo-dura-todo-el-dia.test.ts`: fin "2026-12-10" a las 22:00 del 9/12 (Uruguay) → quedan horas.

```comprobar
usa: restriccionesDeLaCelda en src/lib/invitados/leer-planilla.ts
usa: no hay ninguna regla de WhatsApp activa para cobros en src/app/actions/invoices.ts
usa: lecturaIncompleta en src/lib/asistente/avisar-al-duenio.ts
usa: nombreDelArea en src/lib/asistente/avisar-al-duenio.ts
usa: mutateGenericJsonArray en src/lib/asistente/que-puede-hacer-solo.ts
usa: finDelDiaEnUruguay en src/components/promo/PromoCountdown.tsx
prueba: src/__tests__/la-planilla-entiende-el-celiaco-con-tilde.test.ts
prueba: src/__tests__/los-recordatorios-sin-reglas-avisan.test.ts
prueba: src/__tests__/los-ajustes-del-asistente-no-se-pisan.test.ts
prueba: src/__tests__/la-promo-dura-todo-el-dia.test.ts
```

# Orden 402 — Robot, vuelta 40 (3/12/2026): lecturas fallidas que disparan tareas, la seña pendiente que no se borra, y lo que viaja del invitado

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 401** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 2 y
3 tocan plata y datos de personas: los revisa Claude línea por línea.

## Bloque 1 — Una lectura fallida no hace correr las tareas de nuevo (PRIMERO)
- `estadoDeLasTareas` (`src/lib/automatico/tareas-automaticas.ts` ~206): `readData(ARCHIVO, {}).catch(...)` no ve la lectura
  fallida (`readData` no tira: devuelve `{}` marcado). Con la base lenta, todas figuran "Nunca corrió" y
  `dispararTareasVencidasDeFondo` (`src/app/actions/tareas-automaticas.actions.ts` ~48-90) las corre: el blog, las
  métricas y los posteos programados salen otra vez. Si `esLecturaFallida(marcas)`, cada tarea va con estado
  `'sin-datos'` y nadie la dispara; el panel dice "No se pudo leer el estado de las tareas".
- `runMarketingAutomation` (`src/lib/marketing-automation.ts` ~129): con el estado fallido, `isDue` (~72) da todo vencido,
  se publica otra nota con IA y (~203-207, ~292) se guarda un estado sin las marcas viejas. Si
  `esLecturaFallida(state)`, no corre nada y devuelve `success: false` con "No se pudo leer el estado de la
  automatización" (función `estadoDeLaAutomatizacionLeido`).

## Bloque 2 — "Recibo de seña pendiente" se borra cuando el recibo sale
`src/app/actions/fiesta/documentos.actions.ts` (~395 y ~417) hace `delete updatedFiesta.reciboSenaPendiente` y guarda con
`saveFiesta`, que con la marca de lectura (`src/app/actions/fiesta/fiesta.actions.ts` ~346-358) sólo recorre las claves que
**llegan**: una clave borrada no llega y queda la vieja. El cartel (`src/components/panels/doc--contrato-servicio.tsx`
~405-412) sigue diciendo "Recibo de seña pendiente" con el recibo ya hecho, y alguien puede hacer un segundo.
- En `documentos.actions.ts`, en vez de `delete`, `reciboSenaPendiente: null`, y en `saveFiesta` un `null` en la entrada
  borra el campo (función `quitarLosQueVienenEnNull`).
- La prueba `src/__tests__/el-reintento-del-contrato-engancha-la-sena.test.ts` (~75) usa un almacén sin marca de lectura:
  sumá un caso con la marca (`marcaDe`), que con el arreglo pasa y sin él falla.

## Bloque 3 — Confirmar por nombre no devuelve el teléfono ni las alergias de otro
`submitPublicRsvp` (`src/app/actions/fiesta/invitados.actions.ts` ~509-596): sin token busca por nombre, y
`soloLoDelInvitado` (~51-56) devuelve el invitado **entero**: quien escribe "valentina perez" recibe su teléfono, sus
alergias y sus acompañantes. La decisión del dueño (22/9) es que devuelva la credencial y el QR: eso queda. Cuando no es
su propio registro (`!updatingOwnRecord`), la respuesta lleva sólo `id`, `nombre`, `rsvp`, `mesa` y la credencial
(función `loQueVuelvePorNombre`). Con el token, como hoy.

## Bloque 4 — El costo por fiesta de la publicidad mira el mismo mes que el gasto
`calculateCommercialAdsRoi` (`src/lib/presencia-digital/metricas-historicas.ts` ~128-172) cuenta prospectos y fiestas
**desde siempre** contra el gasto de Meta de 30 días (`src/lib/marketing/meta-ads.ts` ~131): $12.000 en el mes sin
cerrar nada y 4 fiestas de 2024 muestran "Costo por fiesta $3.000, recomendado mantener". Pasale `since`
(`src/app/actions/presencia-digital.ts` ~65-75, la misma `since30Days`) y que cuente sólo lo que entró en ese período.
Con 0 cierres: "Gastó $12.000 sin cierres en el período".

## Barrido en toda la app
- **Pregunta 311** (un `.catch` sobre `readData` para "si falla, vacío"): buscá `readData` seguido de `.catch(() =>` en
  `src/lib/` y `src/app/actions/`: el `catch` no ve la lectura fallida.
- **Pregunta 312** (un campo que se borra con `delete` y se guarda por una mezcla que sólo mira las claves que llegan):
  buscá `delete updatedFiesta.` y `delete fiesta.` seguidos de `saveFiesta(`. Plata: listalo, lo revisa Claude.
- **Pregunta 313** (una métrica que divide un período por un total histórico): buscá los `spend /` y `gasto /` en
  `src/lib/presencia-digital/` y `src/lib/marketing/`.
- **Pregunta 283**, caso nuevo: la confirmación por nombre. **Pregunta 258**, caso nuevo: el estado de la automatización.

## Qué tiene que comprobar cada prueba
- `src/__tests__/una-lectura-fallida-no-dispara-tareas.test.ts`: marcas fallidas → ninguna tarea corre; estado de la
  automatización fallido → no se publica nada.
- `src/__tests__/la-sena-pendiente-se-borra-con-la-marca.test.ts`: con la marca de lectura, tras el recibo la fiesta queda
  sin `reciboSenaPendiente`.
- `src/__tests__/confirmar-por-nombre-no-trae-datos-de-otro.test.ts`: sin token, la respuesta no trae `contacto` ni
  `alergiasEspecificas`; con token, sí.
- `src/__tests__/el-costo-por-fiesta-mira-el-mes.test.ts`: el caso de los $12.000.

```comprobar
usa: sin-datos en src/lib/automatico/tareas-automaticas.ts
usa: estadoDeLaAutomatizacionLeido en src/lib/marketing-automation.ts
no-usa: delete updatedFiesta.reciboSenaPendiente en src/app/actions/fiesta/documentos.actions.ts
usa: quitarLosQueVienenEnNull en src/app/actions/fiesta/fiesta.actions.ts
usa: loQueVuelvePorNombre en src/app/actions/fiesta/invitados.actions.ts
usa: since en src/lib/presencia-digital/metricas-historicas.ts
usa: sin cierres en el período en src/lib/presencia-digital/metricas-historicas.ts
prueba: src/__tests__/una-lectura-fallida-no-dispara-tareas.test.ts
prueba: src/__tests__/la-sena-pendiente-se-borra-con-la-marca.test.ts
prueba: src/__tests__/confirmar-por-nombre-no-trae-datos-de-otro.test.ts
prueba: src/__tests__/el-costo-por-fiesta-mira-el-mes.test.ts
```

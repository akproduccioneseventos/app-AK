# Orden 388 — Robot, vuelta 26 (3/12/2026): el salón con 15% al prospecto, plantillas que se pierden, clima y permisos

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 387** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques
1, 2 y 6 tocan plata o permisos: los revisa Claude línea por línea.

## Bloque 1 — El prospecto ve el salón Club Uruguay sin el 15% proyectado
Decisión del dueño (`docs/YA-RESUELTO.md`, "El ajuste anual no se le muestra al prospecto"): sin proyección ni 15% en
el simulador. `src/app/simulador-de-presupuesto/page.tsx` (~792-802) arma
`costoFinal = projection.applies ? projection.adjustedTotal : precioBasePromo` con `buildAnnualAdjustmentProjection`,
y eso se muestra en "Alquiler del salón" y en "Total de referencia" (~2360-2371 y ~2785-2792). Para un evento de 2027
el prospecto ve $22.989 en vez de $19.990. Lo que se **muestra** al prospecto es `precioBasePromo`; el ajuste
sigue yendo en el presupuesto y el contrato como hoy. No toques el tachado (el doble) ni el 50%.

## Bloque 2 — El uso del cupón registra el descuento real
`src/app/(app)/presupuestos/nuevo/crear/page.tsx` (~625) registra `formData.cuponDescuento`, fijado una sola vez en
`src/components/presupuestos/paso-3-resumen.tsx` (~77). Si después cambian los invitados, el presupuesto descuenta otro
monto y el informe de cupones (`getCuponStats`, `src/app/actions/cupones.ts` ~364-384) queda corto.
`registrarUsoCuponEnLaBase` (~247) no actualiza un uso ya existente. Registrá el descuento que quedó **guardado** en
el presupuesto (`descuentoValor` del resultado) y, si ya hay uso para ese presupuesto, actualizá su monto con una
función `actualizarUsoCupon` en `src/app/actions/cupones.ts` (también al editar el presupuesto).

## Bloque 3 — Guardar una plantilla o una cláusula no pisa lo guardado si la lectura falló
`src/app/actions/settings.ts`:
- `getContractTemplates` (~236-245): con la lectura fallida (`readData` no tira error, ver `esLecturaFallida` de
  `src/lib/marca-de-lectura.ts`) devuelve las de fábrica, y el guardado (~273 en adelante) las escribe encima: se
  borran las plantillas propias. Si la lectura falló, el guardado **no escribe** y devuelve "No se pudieron leer las
  plantillas. Probá de nuevo." Mejor aún: hacé el guardado adentro de `mutarDocumento`/`mutateGenericJsonArray`
  (`src/lib/generic-json-store.ts`), que ya tira error con la lectura fallida.
- `getContractSettings` (~432-450) devuelve las cláusulas de fábrica con la lectura fallida y
  `src/components/settings/panels/contratos--clausulas.tsx` (~81-105) las guarda encima. Que la lectura traiga
  `lecturaIncompleta: true`, la pantalla muestre "No se pudieron leer las cláusulas" con el botón Guardar apagado, y
  `saveContractSettings` (~453) no escriba si no se pudo leer antes.

## Bloque 4 — El pronóstico mira el día de la fiesta
`src/lib/asistente/clima-de-las-fiestas.ts` (~68): `new Date(fecha)` con "AAAA-MM-DD" (lo pasa ~141) cae el día
anterior y busca el pronóstico de la víspera. Usá `parseUruguayDate` de `src/lib/utils.ts`. (El escaneo de la pregunta
264 no lo agarró porque la variable se llama `fecha`: ampliá su búsqueda, ver barrido.)

## Bloque 5 — La fiesta de muestra del auditor
`src/lib/automatico/al-entrar-a-la-app.ts`:
- ~385 y ~390: `accessKey: 'muestra-auditor-key-fija'` y `token-muestra-N` en la base real, y el repositorio es
  público. Generalos al azar (`crypto.randomUUID()`) cuando se crea la fiesta.
- ~369 y ~405: cuando la tarea no escribe (`omitido: 'auditor_no_escribe'`), que devuelva `skipped: true` para que
  no se anote como corrida (~487).

## Bloque 6 — El asistente de WhatsApp usa los permisos de la persona, no el nombre del rol
`src/lib/asistente/por-whatsapp.ts` (~145-154): el perfil sale del texto del rol (`/secret|coordin|administr|ventas/`
→ secretaria) y con eso ve la agenda y las cuotas vencidas, aunque esa persona no tenga ORGANIZACION. Si el número está
vinculado a un usuario de la app (por su teléfono en la lista de usuarios; llamalo `usuarioVinculado`), usá `puede(usuario, PERMISOS.ORGANIZACION)`
para la agenda y `puede(usuario, PERMISOS.CONTABILIDAD)` para la plata, igual que
`src/lib/multiagent/contexto-negocio.ts` (~47-49). Si no está vinculado, queda como hoy. **No cambies quién está en la
lista ni los roles**: eso lo decide el dueño.

## Barrido en toda la app
- **Pregunta 271** (una lectura fallida que se completa con lo de fábrica y después se guarda encima): buscá en
  `src/app/actions/settings.ts` y el resto de `src/app/actions/` las funciones `get…` que hacen
  `catch { return { ...default…` o `return [...DEFAULT_…]` y tienen un `save…` que escribe lo que la pantalla leyó.
  Listalos y arreglá con la misma regla.
- **Pregunta 264, ampliada**: además de `fechaEvento`, buscá `new Date(fecha)` y `new Date(fechaStr)` donde el valor
  sea "AAAA-MM-DD" (en `src/lib/asistente/`, `src/lib/agentes/`, `src/app/actions/`). Claude amplía el escaneo
  automático en esta misma tanda.
- **Pregunta 272** (un permiso decidido por un texto y no por `puede(...)`): buscá `perfil === 'secretaria'`,
  `perfil === 'dueno'` y expresiones sobre el nombre de un rol que habiliten ver plata o agenda, en `src/lib/` y
  `src/app/actions/`. Lo de plata y permisos: listalo, lo revisa Claude.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-prospecto-ve-el-salon-sin-proyeccion.test.ts`: evento 2027 → el alquiler que se muestra es
  `precioBasePromo`.
- `src/__tests__/las-plantillas-no-se-pisan.test.ts`: con la lectura fallida, guardar una plantilla o las cláusulas no
  escribe nada.
- `src/__tests__/el-pronostico-mira-el-dia-de-la-fiesta.test.ts`: fiesta "2026-12-05" busca el 5/12.
- `src/__tests__/el-asistente-por-whatsapp-mira-los-permisos.test.ts`: número de un usuario con rol "Ventas" sin
  ORGANIZACION → el contexto no trae la agenda.

```comprobar
no-usa: projection.applies ? projection.adjustedTotal : precioBasePromo en src/app/simulador-de-presupuesto/page.tsx
usa: No se pudieron leer las plantillas en src/app/actions/settings.ts
usa: lecturaIncompleta en src/components/settings/panels/contratos--clausulas.tsx
usa: parseUruguayDate en src/lib/asistente/clima-de-las-fiestas.ts
no-usa: muestra-auditor-key-fija en src/lib/automatico/al-entrar-a-la-app.ts
usa: usuarioVinculado en src/lib/asistente/por-whatsapp.ts
usa: actualizarUsoCupon en src/app/actions/cupones.ts
prueba: src/__tests__/el-prospecto-ve-el-salon-sin-proyeccion.test.ts
prueba: src/__tests__/las-plantillas-no-se-pisan.test.ts
prueba: src/__tests__/el-pronostico-mira-el-dia-de-la-fiesta.test.ts
prueba: src/__tests__/el-asistente-por-whatsapp-mira-los-permisos.test.ts
```

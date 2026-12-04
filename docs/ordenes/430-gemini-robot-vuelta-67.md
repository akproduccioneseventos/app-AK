# Orden 430 — Robot, vuelta 67 (4/12/2026): la multa del cambio de fecha, el catálogo que vuelve al precio viejo, la distancia de llegada, el tope de IA del contrato y los botones del Espejo Mágico

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 429** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1, 2 y
4 son plata: los revisa Claude línea por línea.

## Bloque 1 — La multa del cambio de fecha que ve el cliente es la que se cobra (PRIMERO)
La pantalla (`src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx` ~830-836, `getDateChangeImpact`) calcula
`Math.round(paymentSummary.total * 0.1)` sobre el total **con** ajuste anual (~520) y sin restar multas de cambios anteriores.
El servidor (`changeEventDate`, `src/app/actions/fiesta/portal.actions.ts` ~2196-2208) usa `includeAnnualAdjustment: false`
y resta las `multa_cambio_fecha_*` previas. Ejemplo: base $100.000, fiesta en año de ajuste: la pantalla dice "+$11.500",
se cobran $10.000.
- Una función compartida `multaPorCambioDeFecha(presupuesto)` en `src/lib/budget/` (la regla del servidor, que es la buena:
  sin ajuste anual y sin multas previas) que usan las dos. La pantalla la llama con el presupuesto que ya tiene.

## Bloque 2 — Publicar un servicio del catálogo no vuelve atrás su precio
`handleTogglePublicacion` (`src/components/settings/panels/catalogo-servicios.tsx` ~96-100) manda
`saveServicioEmpresa({ ...servicio, estadoPublicacion })` con el servicio leído al abrir, y `saveServicioEmpresa`
(`src/app/actions/servicios-empresa.ts` ~175-180) hace `{ ...actual, ...cambios }`: si otro aplicó un ajuste de precios
(`adjustAllServicePrices`, ~267-300) mientras tanto, el precio vuelve al viejo y la pantalla dice "Servicio publicado".
- Acción nueva `cambiarEstadoPublicacion(id, estado)` que cambia sólo ese campo dentro de `mutateDataItem`, con el mismo
  permiso que `saveServicioEmpresa`. El botón la usa.

## Bloque 3 — La distancia de llegada del personal se guarda acotada y el cartel dice la que se usa
`saveAjustesLlegadaPersonal` (`src/app/actions/settings.ts` ~701-716) guarda cualquier número; con 0 o vacío el cartel
(`src/components/settings/panels/accesos-personal.tsx` ~121-122) dice "0 metros" y la llegada
(`src/app/actions/accesos-personal-view.ts` ~209, `ajustes.radioMetros || 300`) usa 300; con 5 rechaza a todo el personal.
- En el servidor, `radioDeLlegadaValido(n)`: entero entre 50 y 2000; fuera de eso, error "La distancia tiene que estar entre 50
  y 2000 metros". El cartel muestra el valor que devuelve el guardado (`radioGuardado`).

## Bloque 4 — El tope de IA de "Cargar contrato" se reserva antes de llamar
`extractContractDataAction` (`src/app/actions/historicos.ts` ~260-275) lee `hayPresupuestoParaIA()` y anota con
`registrarConsumoIA` después, y `extractContractData` (`src/ai/flows/extract-contract-data.ts` ~93-97) pasa
`consumoYaGestionado: true`, así que el cerebro (`cerebro.ts` ~245) no reserva: dos cargas a la vez pasan el tope.
Igual que la orden 398, bloque 1: reservar con `reservarConsumoIA('extraccion-contrato')` antes, liberar si falla, y no
llamar más `registrarConsumoIA` ni pasar `consumoYaGestionado`.

## Bloque 5 — Los botones del pincel del Espejo Mágico se pueden tocar
`src/app/evento/espejo-magico/[fiestaId]/page.tsx` (~1912-1926): los colores son `w-7 h-7` (28 px) y "Limpiar" tiene texto de
10 px con `py-1.5`. Llevalos a 40 px como mínimo (`w-10 h-10`, `min-h-10`) sin cambiar el aspecto.

## Barrido en toda la app
- **Pregunta 406** (un monto que la pantalla calcula con otra regla que el servidor): buscá en `src/app/portal/` y
  `src/components/` los `* 0.1`, `* 0.3` y cálculos de multas o recargos que no llaman una función de `src/lib/budget/`.
  Plata: listalo, lo revisa Claude.
- **Pregunta 407** (un botón que cambia un campo y manda el objeto entero leído al abrir): buscá `save*({ ...item, campo:` en
  `src/components/` y `src/app/`.
- **Pregunta 408** (un ajuste numérico sin límites que, mal cargado, se reemplaza en silencio o bloquea todo): buscá en
  `src/app/actions/settings.ts` los `save*` que guardan números sin acotar.
- **Pregunta 409** (un botón de una pantalla del invitado más chico que 40 px): buscá `w-7 h-7`, `w-8 h-8`, `h-8` y `py-1`
  sobre `<button` en `src/app/evento/` y `src/app/invitacion/`.
- **Pregunta 299**, caso nuevo: el contrato del bloque 4.

## Qué tiene que comprobar cada prueba
- `src/__tests__/la-multa-que-se-ve-es-la-que-se-cobra.test.ts`: base $100.000 con ajuste y una multa previa →
  `multaPorCambioDeFecha` da lo mismo que `changeEventDate`.
- `tests/firebase/publicar-no-vuelve-el-precio.test.ts`: leer, ajustar precios, cambiar sólo el estado, releer → precio
  ajustado.
- `src/__tests__/la-distancia-de-llegada-se-acota.test.ts`: 0 y 5 → error; 300 → guardado.
- `src/__tests__/el-tope-del-contrato-se-reserva.test.ts`: tope a una llamada, dos cargas a la vez → una sola llamada a la IA.
- `tests/e2e/los-botones-del-espejo-se-tocan.spec.ts`: en 390×844, modo dibujo, cada color y "Limpiar" miden 40 px o más.

```comprobar
usa: multaPorCambioDeFecha en src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx
usa: multaPorCambioDeFecha en src/app/actions/fiesta/portal.actions.ts
usa: cambiarEstadoPublicacion en src/components/settings/panels/catalogo-servicios.tsx
usa: cambiarEstadoPublicacion en src/app/actions/servicios-empresa.ts
usa: radioDeLlegadaValido en src/app/actions/settings.ts
no-usa: ajustes.radioMetros || 300 en src/app/actions/accesos-personal-view.ts
usa: radioGuardado en src/components/settings/panels/accesos-personal.tsx
usa: reservarConsumoIA en src/app/actions/historicos.ts
no-usa: consumoYaGestionado: true, en src/ai/flows/extract-contract-data.ts
no-usa: w-7 h-7 rounded-full border-2 en src/app/evento/espejo-magico/[fiestaId]/page.tsx
prueba: src/__tests__/la-multa-que-se-ve-es-la-que-se-cobra.test.ts
prueba: tests/firebase/publicar-no-vuelve-el-precio.test.ts
prueba: src/__tests__/la-distancia-de-llegada-se-acota.test.ts
prueba: src/__tests__/el-tope-del-contrato-se-reserva.test.ts
prueba: tests/e2e/los-botones-del-espejo-se-tocan.spec.ts
```

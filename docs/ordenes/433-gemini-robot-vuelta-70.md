# Orden 433 — Robot, vuelta 70 (4/12/2026): la fecha que ofrece el formulario de noche es la de mañana

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 432** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los dos bloques son
fechas de plata: los revisa Claude línea por línea.

## Bloque 1 — El mantenimiento de un activo fijo arranca con el día de Uruguay
`src/app/(app)/empresa/activos-fijos/[id]/editar/page.tsx` (~55): `useState(() => new Date().toISOString().split('T')[0])`.
Entre las 21 y las 24 de Uruguay el campo "Fecha del mantenimiento" ofrece mañana; el 30/11 a las 22:00 ofrece 1/12 y el gasto
cae en diciembre. Usá `hoyEnUruguay()` (`src/lib/utils.ts`).

## Bloque 2 — El primer pago al salón arranca con el día de Uruguay
`src/components/panels/salones--club-uruguay.tsx` (~201): el estado inicial usa `new Date().toISOString().split('T')[0]`, y el
reinicio (~242) ya usa `hoyEnUruguay()`. Usá `hoyEnUruguay()` también en el inicial.

## Barrido en toda la app
- **Pregunta 419** (un campo de fecha que arranca con "hoy" en hora de Greenwich): buscá
  `new Date().toISOString().split('T')[0]` y `new Date().toISOString().slice(0, 10)` en `src/app/` y `src/components/` como
  valor inicial de un campo. Los que ya piden otras órdenes (contenido público, orden 400) no se repiten.

## Qué tiene que comprobar la prueba
- `src/__tests__/la-fecha-del-formulario-es-de-uruguay.test.tsx`: con el reloj en 2026-12-01T01:00Z (30/11 22:00 en Uruguay),
  el campo del mantenimiento y el del primer pago al salón muestran 2026-11-30.

```comprobar
no-usa: useState(() => new Date().toISOString().split('T')[0]) en src/app/(app)/empresa/activos-fijos/[id]/editar/page.tsx
no-usa: fecha: new Date().toISOString().split('T')[0], en src/components/panels/salones--club-uruguay.tsx
prueba: src/__tests__/la-fecha-del-formulario-es-de-uruguay.test.tsx
```

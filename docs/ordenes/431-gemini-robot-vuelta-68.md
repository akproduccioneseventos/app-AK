# Orden 431 — Robot, vuelta 68 (4/12/2026): la seña del 20% y de $20.000, el simulador que delata precios, el ajuste de márgenes doble, el enlace del personal bloqueado, la cuenta de Google inventada y los nombres repetidos de insumos

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 430** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1, 2,
3, 4 y 5 son plata y permisos: los revisa Claude línea por línea.

## Bloque 1 — El presupuesto que ve el cliente no habla del 20% de seña (PRIMERO)
`defaultCompanyInfo.defaultDocumentNotes` (`src/types/settings.ts` ~326) dice "debe abonar el 20% del total como seña", y la
vista del presupuesto (`src/app/(app)/presupuestos/[id]/ver/page.tsx` ~1166-1170) lo muestra cuando el presupuesto no tiene
notas. La seña es $5.000 configurable en Ajustes (decisión del dueño, orden 356).
- Cambiá el texto por defecto a uno sin porcentaje ni monto ("El presupuesto es válido por 30 días. La fecha se reserva con
  una seña.") en la constante `NOTAS_POR_DEFECTO_DEL_PRESUPUESTO`, y si una nota guardada contiene "20% del total como seña",
  la vista la reemplaza por esa constante.

## Bloque 2 — Registrar una seña no arranca con $20.000
`src/components/crm/RegisterDepositDialog.tsx` (~39): `useState('20000')`. Si el operador confirma sin mirar, el recibo sale
por $20.000. Precargá con `seniaDelContrato(presupuesto, bookingDepositAmount)` (`senia-valor.ts` ~9), con el
valor de Ajustes.

## Bloque 3 — Con los precios escondidos, el simulador no muestra la diferencia de un servicio
`src/app/simulador-de-presupuesto/page.tsx` (~1658-1670 y ~3310-3313): con `mostrarPrecios` apagado, al quitar o agregar un
servicio en el paso 4 aparece "Diferencia aplicada: −$3.400 en el total", que delata el precio del servicio (orden 343,
bloque 3). Sacá el cartel de la diferencia (se queda sólo el "Total"): el efecto que arma `priceDeltaFeedback` no se usa
más.

## Bloque 4 — Reintentar el ajuste de márgenes no lo aplica dos veces
`adjustAllDishMarginsInterno` (`src/app/actions/menus-catering.ts` ~452-470) suma `percentage` al margen y guarda menú por menú:
si falla en el tercero y se reintenta, los dos primeros quedan con el doble. Igual que el ajuste de insumos
(`src/app/actions/insumos.ts` ~314-317, `operationId` obligatorio): `adjustAllDishMargins(percentage, operationId)` con recibo
por menú (función `margenYaAjustado`), y la pantalla (`src/app/(app)/empresa/menus/page.tsx` ~159-170) genera el
`operationId` al abrir el diálogo y lo reusa en el reintento.

## Bloque 5 — El enlace del personal no se bloquea porque haya otra sesión abierta
`src/app/actions/accesos-personal.ts` (~96-104): con una sesión del equipo sin permiso sobre la fiesta, devuelve
`sin-permiso` sin mirar el `accessToken`. Un fotógrafo con su enlace válido, en un teléfono con la sesión de otro, queda
afuera. Si la sesión no alcanza, se sigue con el enlace (función `probarElEnlaceIgual`).

## Bloque 6 — Agendar sin cuenta de Google no inventa una
`src/app/actions/multiagent.ts` (~828-834): si no hay cuenta de la empresa, arma una con `accessToken: 'mock_token'` y llama a
Google igual. Sin cuenta, que conteste "No hay una cuenta de Google conectada: conectala en Ajustes" sin llamar a nada.

## Bloque 7 — Crear y editar un insumo usan la misma regla de nombre repetido
`src/app/actions/insumos.ts`: al editar (~150-155) compara sólo el nombre; al crear (~226-229), nombre y categoría. Usá la de
crear en los dos (función `nombreRepetido(inventario, nombre, categoria, id?)`).

## Barrido en toda la app
- **Pregunta 410** (un texto por defecto que contradice un ajuste o una decisión): buscá en `src/types/settings.ts` y
  `src/lib/` los textos por defecto con porcentajes, montos o plazos.
- **Pregunta 411** (un monto de plata precargado con un número fijo): buscá `useState('` con números de 4 o más cifras en
  `src/components/`. Plata: listalo, lo revisa Claude.
- **Pregunta 412** (una diferencia que delata lo que se decidió esconder): buscá en el simulador y el portal los carteles que
  muestran la resta entre dos totales.
- **Pregunta 413** (un ajuste relativo masivo sin número de operación): buscá en `src/app/actions/` los `+ percentage` y
  `* (1 + pct` que guardan en un bucle.
- **Pregunta 414** (una sesión que alcanza para frenar una llave válida): buscá `motivo: 'sin-permiso'` y los `catch` que
  devuelven antes de mirar el enlace.
- **Pregunta 415** (un dato inventado en un camino real): buscá `mock_`, `fake`, `demo@` en `src/app/actions/` y `src/lib/`
  fuera de pruebas.
- **Pregunta 416** (crear y editar con reglas distintas para lo mismo): buscá en `src/app/actions/` los "Ya existe" y compará
  los dos caminos.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-presupuesto-no-dice-20-por-ciento.test.ts`: vista sin notas → no aparece "20%".
- `src/__tests__/la-sena-no-arranca-en-20000.test.tsx`: el diálogo abre con el valor de Ajustes (5000).
- `tests/e2e/el-simulador-no-delata-la-diferencia.spec.ts`: precios escondidos, paso 4, quitar un servicio → no aparece
  "Diferencia aplicada".
- `src/__tests__/el-ajuste-de-margenes-no-se-duplica.test.ts`: falla en el tercer menú, reintento con el mismo
  `operationId` → margen 110, no 120.
- `src/__tests__/el-enlace-del-personal-con-otra-sesion.test.ts`: sesión sin permiso + enlace válido → autorizado.

```comprobar
usa: NOTAS_POR_DEFECTO_DEL_PRESUPUESTO en src/types/settings.ts
usa: NOTAS_POR_DEFECTO_DEL_PRESUPUESTO en src/app/(app)/presupuestos/[id]/ver/page.tsx
usa: seniaDelContrato en src/components/crm/RegisterDepositDialog.tsx
no-usa: Diferencia aplicada en src/app/simulador-de-presupuesto/page.tsx
usa: margenYaAjustado en src/app/actions/menus-catering.ts
usa: operationId en src/app/(app)/empresa/menus/page.tsx
usa: probarElEnlaceIgual en src/app/actions/accesos-personal.ts
no-usa: mock_token en src/app/actions/multiagent.ts
usa: nombreRepetido en src/app/actions/insumos.ts
prueba: src/__tests__/el-presupuesto-no-dice-20-por-ciento.test.ts
prueba: src/__tests__/la-sena-no-arranca-en-20000.test.tsx
prueba: tests/e2e/el-simulador-no-delata-la-diferencia.spec.ts
prueba: src/__tests__/el-ajuste-de-margenes-no-se-duplica.test.ts
prueba: src/__tests__/el-enlace-del-personal-con-otra-sesion.test.ts
```

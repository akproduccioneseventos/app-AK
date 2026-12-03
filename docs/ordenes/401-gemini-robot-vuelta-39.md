# Orden 401 — Robot, vuelta 39 (3/12/2026): el aumento de invitados con el ajuste dos veces, y avisos que no llegan

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 400** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 1 es
plata: lo revisa Claude línea por línea.

## Bloque 1 — El portal no suma el ajuste anual dos veces al agregar invitados (PRIMERO)
`src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx` (~519-520) arma `totalPresupuesto = estadoDeCuenta.total`,
que **ya** trae el 15% (`calcularEstadoDeCuenta`, `src/lib/budget/saldo-con-ajuste.ts` ~73-75), y lo pasa (~943-949) a
`estimateGuestIncrease` (`src/lib/client-portal/client-portal-summary.ts` ~215-225), que divide por invitados y le vuelve
a aplicar el 15%. $100.000 por 100 invitados, ajuste 15%, +10 adultos: muestra $13.225 de extra (debería ser $11.500).
- Pasale el total **sin** ajuste: `currentTotal: estadoDeCuenta.totalBase || totalPresupuesto` (sin ajuste vigente,
  `totalBase` es el total de siempre). No cambies `estimateGuestIncrease`.
- Prueba: el caso de arriba → $11.500 y nuevo total $126.500.

## Bloque 2 — Cuando alguien del personal dice que no va, el equipo se entera
`src/app/acceso-personal/[tokenId]/page.tsx` (~140) dice "Notificamos al equipo que no podés asistir", y
`responderAsistenciaPersonal` (`src/app/actions/accesos-personal-view.ts` ~107-153) sólo guarda
`asistenciaConfirmada: false`. Que cree un aviso para el equipo de la fiesta con `createNotification` ("Juan no puede ir a
<fiesta>: <motivo>"), en una función `avisarQueNoVa`. Es un aviso interno de la app: no sale nada para afuera.

## Bloque 3 — El operador de la noche no dice "sin stock bajo" si no pudo calcular
`src/lib/agentes/motor-agentes.ts` (~671-673): si `calcularTragosDisponibles` (~702-731) devuelve `null` (unidad distinta,
insumo sin cantidad, insumo repetido) el trago se toma como "con stock de sobra", y (~685) dice "sin … recetas con stock
bajo detectados". Junta esos tragos y suma a `acciones` "No pude revisar el stock de <trago>: revisá la unidad o la
cantidad del insumo"; con alguno así, no se dice "sin stock bajo".

## Bloque 4 — La migración de 2027 avisa si quedó a medias
`src/lib/automatico/empezar-2027.ts` (~336-353): un `en_progreso` se toma como "ya corrió" para siempre. Si el servidor se
corta entre guardar presupuestos (~712) y borrar las fiestas viejas (~738-750), queda a medias sin que nadie lo sepa. Si
`en_progreso` tiene más de 30 minutos (`iniciadaEn`), se marca `interrumpida` y se crea un aviso para el dueño
("La limpieza de 2027 quedó a medias: revisala en Ajustes"), en una función `migracionQuedoAMedias`. **No** se vuelve a
correr sola: el dueño decide.

## Bloque 5 — Un chico
`src/app/evento/en-vivo/[fiestaId]/page.tsx` (~292): el campo "Tu nombre" del saludo tiene `h-8 text-xs` (32 px). Pasalo
a `h-10 text-sm` como el del saludo (~301).

## Barrido en toda la app
- **Pregunta 308** (un total que ya trae el ajuste y se le vuelve a aplicar): buscá en `src/app/portal/`,
  `src/lib/client-portal/` y `src/lib/budget/` los `estadoDeCuenta.total` o `adjustedTotal` que se pasan a una función que
  multiplica por `1 + porcentaje / 100`. Plata: listalo, lo revisa Claude.
- **Pregunta 309** (un "no pude calcular" tomado como "está bien"): buscá `!== null &&` seguido de una comparación en las
  alertas de `src/lib/agentes/` y `src/lib/automatico/`.
- **Pregunta 310** (un estado "en progreso" que nunca vence): buscá `en_progreso` y `'procesando'` en `src/lib/` y mirá que
  tengan un tope de tiempo.
- **Pregunta 307**, caso nuevo: "Notificamos al equipo" (personal).

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-aumento-de-invitados-lleva-el-ajuste-una-vez.test.ts`: el caso del bloque 1.
- `src/__tests__/el-equipo-se-entera-de-quien-no-va.test.ts`: tras responder "no voy", hay un aviso con el motivo.
- `src/__tests__/no-pude-calcular-no-es-stock-de-sobra.test.ts`: insumo en "l" y receta en "ml" → aparece "No pude
  revisar el stock".

```comprobar
usa: estadoDeCuenta.totalBase en src/app/portal/c/[accessKey]/PublicPortalClientExperience.tsx
usa: avisarQueNoVa en src/app/actions/accesos-personal-view.ts
usa: No pude revisar el stock de en src/lib/agentes/motor-agentes.ts
usa: migracionQuedoAMedias en src/lib/automatico/empezar-2027.ts
no-usa: className="h-8 text-xs bg-slate-900 border-slate-800 text-white placeholder:text-slate-500" en src/app/evento/en-vivo/[fiestaId]/page.tsx
prueba: src/__tests__/el-aumento-de-invitados-lleva-el-ajuste-una-vez.test.ts
prueba: src/__tests__/el-equipo-se-entera-de-quien-no-va.test.ts
prueba: src/__tests__/no-pude-calcular-no-es-stock-de-sobra.test.ts
```

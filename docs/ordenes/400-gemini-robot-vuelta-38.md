# Orden 400 — Robot, vuelta 38 (3/12/2026): el personal que se suma dos veces o se borra, y automáticos que repiten

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 399** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. El bloque 1 toca
sueldos: lo revisa Claude línea por línea.

## Bloque 1 — El personal de la fiesta: la cocina y los mozos se piden una vez, y guardar no borra a otro (PRIMERO)
- `src/components/fiestas/panels/personal.tsx` (~154-165, `findAndAdd`) suma un pedido por cada ítem del presupuesto. Con
  "Mozo de cocina" y "Chef" en el mismo presupuesto, la cocina sale dos veces (~213-217): 100 invitados dan 2 chef y 6
  ayudantes en vez de 1 y 3 (`src/lib/fiesta/personal-por-invitados.ts`). Lo mismo con dos ítems de mozos (~193).
  La cocina y los mozos se agregan **una sola vez** por fiesta (bandera `yaSePidio`), con la cuenta por invitados de
  siempre. Lo demás (DJ, fotógrafo, porteros) no cambia.
- El autoguardado (~238-242) manda la lista entera que se leyó al abrir, y `updatePersonal`
  (`src/app/actions/fiesta/personal.actions.ts` ~116-136) arma `personalAsignado` sólo con lo que llegó: alguien sumado
  en el medio (otra pantalla o la sincronización) desaparece y la pantalla dice "guardado". La pantalla manda los
  cambios como altas, bajas y cambios (`cambiosDelPersonal(original, actual)`), y el servidor los aplica sobre la lista
  fresca: lo que no está en ninguno de los tres queda como está.

## Bloque 2 — El cobrador no deja el mismo recordatorio dos veces
`ejecutarCobrador` (`src/lib/agentes/motor-agentes.ts` ~414-438) filtra lo ya encolado con la lista leída al principio y
agrega sin mirar la de ese momento. Con dos corridas a la vez (la ruta del asistente proactivo,
`src/app/api/cron/asistente-proactivo/route.ts` ~78, corre sin candado), el mismo `msg_pago_…` queda dos veces en la
bandeja. Adentro del mutador, sacá los `id` que ya estén (como el perseguidor, ~337-341), con una función
`sinLosQueYaEstan`. Y la ruta usa `intentarAdquirirLock` como `src/app/api/cron/publicar-programados/route.ts`.

## Bloque 3 — Una lectura fallida del blog no fuerza una nota nueva
`src/lib/automatico/al-entrar-a-la-app.ts` (~237 y ~262-269): `readData('blog-posts.json', [])` con la lectura fallida da
`[]`, `cantPostsAntes` es 0 y se manda `force: true`: se publica otra nota con IA aunque la última sea de hace 3 horas.
Si `esLecturaFallida(posts)`, no se genera y la tarea se anota con `marcarFallo` ("No se pudieron leer las notas del
blog"). Lo mismo en `src/lib/marketing-automation.ts` (~222).

## Bloque 4 — El asistente no promete deshacer lo que no se puede deshacer
`src/lib/asistente/que-puede-hacer-solo.ts` (~156): "Podés deshacerla dentro de las próximas 24 horas desde la app" y
`src/lib/asistente/por-whatsapp.ts` (~16 y ~637): "Ejecutado con 24h para deshacer". No existe ninguna forma de
deshacer: `deshacerDisponibleHasta` (~170) no lo lee nadie. Sacá la promesa: "✅ Acción confirmada." y
"Ejecutado", y el campo `deshacerDisponibleHasta`.

## Bloque 5 — La fecha de las notas del blog, en Uruguay
- `src/components/settings/panels/contenido-publico.tsx` (~273): `publishedAt` con `toISOString().split('T')[0]`: a las 22
  sale con el día de mañana. Usá `hoyEnUruguay()` (`src/lib/utils.ts`).
- `src/app/actions/blog.ts` (~130-134): la "próxima" con `new Date(proxMs).toISOString()`. Contá con `parseUruguayDate` y
  mostrá con `hoyEnUruguay(new Date(proxMs))`.

## Barrido en toda la app
- **Pregunta 306** (un pedido que se agrega una vez por cada ítem que lo menciona): buscá en `src/components/` y
  `src/app/actions/` los `.forEach(` sobre ítems del presupuesto que llaman a un `push`/`findAndAdd` sin mirar si ya se
  agregó. Personal y comida: listalo, lo revisa Claude.
- **Pregunta 307** (una promesa de "deshacer", "recuperar" o "volver atrás" sin función que lo haga): buscá
  `deshacer`, `recuperar` y `volver atrás` en textos de `src/` y mirá que exista quien lo hace.
- **Pregunta 258**, caso nuevo: el blog forzado. **Pregunta 270**, caso nuevo: el autoguardado del personal.
  **Pregunta 253**, caso nuevo: el cobrador.

## Qué tiene que comprobar cada prueba
- `src/__tests__/la-cocina-se-pide-una-vez.test.ts`: "Mozo de cocina" + "Chef" con 100 invitados → 1 chef y 3 ayudantes.
- `src/__tests__/el-personal-no-borra-al-que-sumo-otro.test.ts`: Carla se suma en el medio y se cambia el rol de Bruno →
  Carla sigue.
- `src/__tests__/el-cobrador-no-repite.test.ts`: dos corridas a la vez (base que devuelve copias) → un mensaje por cuota.
- `src/__tests__/el-blog-no-se-fuerza-con-la-lectura-fallida.test.ts`: lectura fallida → no se llama a la generación.

```comprobar
usa: yaSePidio en src/components/fiestas/panels/personal.tsx
usa: cambiosDelPersonal en src/components/fiestas/panels/personal.tsx
usa: cambiosDelPersonal en src/app/actions/fiesta/personal.actions.ts
usa: sinLosQueYaEstan en src/lib/agentes/motor-agentes.ts
usa: intentarAdquirirLock en src/app/api/cron/asistente-proactivo/route.ts
usa: No se pudieron leer las notas del blog en src/lib/automatico/al-entrar-a-la-app.ts
no-usa: Podés deshacerla dentro de las próximas 24 horas en src/lib/asistente/que-puede-hacer-solo.ts
no-usa: 24h para deshacer en src/lib/asistente/por-whatsapp.ts
no-usa: publishedAt: new Date().toISOString().split('T')[0] en src/components/settings/panels/contenido-publico.tsx
no-usa: new Date(proxMs).toISOString() en src/app/actions/blog.ts
prueba: src/__tests__/la-cocina-se-pide-una-vez.test.ts
prueba: src/__tests__/el-personal-no-borra-al-que-sumo-otro.test.ts
prueba: src/__tests__/el-cobrador-no-repite.test.ts
prueba: src/__tests__/el-blog-no-se-fuerza-con-la-lectura-fallida.test.ts
```

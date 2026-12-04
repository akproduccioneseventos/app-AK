# Orden 418 — Robot, vuelta 56 (4/12/2026): el resumen del blog que sale dos veces, el sueldo que se ve en $0, el gasto del recibo un día antes, el barman que no se pide y "en oras"

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 417** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Los bloques 1 a
3 son lo que sale para afuera y plata: los revisa Claude línea por línea.

## Bloque 1 — El resumen mensual del blog no sale dos veces a cada suscriptor (PRIMERO)
`src/app/api/cron/blog-suscriptores-mensual/route.ts` (~21) llama `enviarResumenMensualBlogASuscriptores()` **sin
candado**; la misma tarea corre al entrar a la app (`src/lib/automatico/al-entrar-a-la-app.ts` ~191 y ~297-300), que sí
toma `intentarAdquirirLock`. La defensa `ultimoMensualAt` (`src/lib/blog/suscriptores.ts`) se marca después de cada envío:
si las dos corridas arrancan juntas, las dos leen la lista sin marcar y mandan. 3 suscriptores → 6 mails. Tomá el mismo
candado en la ruta, como `src/app/api/cron/publicar-programados/route.ts` (~30-33): si no se consigue, responder
`omitidoPorConcurrencia: true` sin mandar nada.

## Bloque 2 — El sueldo del recibo y de Personal muestra lo mismo que se cuenta
Si el monto del sueldo quedó en 0 (se borró para reescribirlo: `handleSalaryChange` guarda en cada tecla), el costo de la
fiesta usa el sueldo base del rol (`resolverSueldoDelRol`, `src/lib/fiesta/sueldo-del-rol.ts` ~14, a propósito) y el
desglose del recibo también (`src/components/panels/personal--recibos.tsx` ~543), pero:
- el PAGO TOTAL impreso (`personal--recibos.tsx` ~598, `formatCurrency(detail.eventSalary)`) dice $0;
- la pantalla de Personal (`src/components/fiestas/panels/personal.tsx` ~896 y ~965, `formatCurrency(a.eventSalary)` y
  `formatCurrency(item.eventSalary)`) dice $0.
Ejemplo: mozo con base $2.100 → costo $2.100, papel y pantalla $0. Que las tres vistas muestren
`resolverSueldoDelRol({ eventSalary }, rol)`. No cambies la regla de que 0 cae al base.

## Bloque 3 — El gasto leído de un recibo con IA no queda un día antes
`src/app/(app)/empresa/contabilidad/gastos/page.tsx` (~155-156): `new Date(data.date)` con `data.date` "2026-12-01"
(`src/ai/flows/extract-receipt-data.ts` ~13) es medianoche de Greenwich, el 30/11 a las 21:00 en Uruguay: el calendario
muestra el 30 de noviembre y el gasto cae en el cierre de noviembre. Una fecha sola se toma al mediodía de Uruguay
(`new Date(\`${data.date}T12:00:00-03:00\`)`, como el `formatDate` de esa página, función `fechaDelRecibo`).

## Bloque 4 — "Personal necesario" pide barman con la misma regla que el armado automático
`src/components/fiestas/panels/personal.tsx` (~171-174): `hasBarra` busca sólo "barra", "trago" o "licuado" en el
nombre. El armado (`src/app/actions/fiesta/fiesta.actions.ts` ~1399) también cuenta `categoriaServicio === 'Servicio de
bebidas'`. Un ítem "Bebidas y vasos" de esa categoría crea la vacante de barman y el panel no la lista como necesaria.
Usá la misma regla: sacala a una función compartida `pideBarman(items)` que usen los dos.

## Bloque 5 — El filtro de las respuestas a comentarios no deja "oras"
`src/lib/social-media/clasificador-comentarios.ts` (~44): `.replace(/24\s*hs?/gi, '')` sobre "24 horas" se come "24 h" y
deja "te contestamos en oras". Primero sacá "24 horas" entero (`/24\s*horas?/gi`) y recién después "24 hs".

## Barrido en toda la app
- **Pregunta 365** (una tarea que corre desde dos puertas y sólo una toma el candado): por cada `src/app/api/cron/*/route.ts`
  que manda algo para afuera, mirá si la misma función corre en `al-entrar-a-la-app.ts` y si la ruta toma
  `intentarAdquirirLock`.
- **Pregunta 366** (el mismo monto que una vista muestra crudo y otra resuelto): buscá `formatCurrency(` sobre
  `eventSalary`, `precio` o `monto` en `src/components/` donde otra vista del mismo dato usa una función que lo resuelve.
  Plata: listalo, lo revisa Claude.
- **Pregunta 367** (un filtro que borra una palabra prohibida a medias): buscá en `src/lib/social-media/` y `src/ai/` los
  `.replace(` de palabras prohibidas y probá cada uno con la forma larga de la palabra.
- **Pregunta 70**, caso nuevo: el gasto del recibo. **Pregunta 358**, caso nuevo: el barman del panel.

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-resumen-del-blog-sale-una-vez.test.ts`: con el candado tomado por otra corrida, la ruta no llama a
  `enviarResumenMensualBlogASuscriptores`.
- `src/__tests__/el-sueldo-en-cero-se-ve-como-se-cuenta.test.ts`: `eventSalary: 0`, rol con base $2.100 → la vista del
  recibo y la de Personal muestran $2.100.
- `src/__tests__/el-gasto-del-recibo-no-corre-el-dia.test.ts`: "2026-12-01" → `hoyEnUruguay(fechaDelRecibo(...))` da
  "2026-12-01".
- `src/__tests__/el-filtro-no-deja-oras.test.ts`: "te contestamos en 24 horas" → no contiene "oras".

```comprobar
usa: intentarAdquirirLock en src/app/api/cron/blog-suscriptores-mensual/route.ts
no-usa: <span className="hidden print:inline">{formatCurrency(detail.eventSalary)}</span> en src/components/panels/personal--recibos.tsx
usa: resolverSueldoDelRol en src/components/fiestas/panels/personal.tsx
usa: fechaDelRecibo en src/app/(app)/empresa/contabilidad/gastos/page.tsx
usa: pideBarman en src/components/fiestas/panels/personal.tsx
usa: pideBarman en src/app/actions/fiesta/fiesta.actions.ts
usa: 24\s*horas? en src/lib/social-media/clasificador-comentarios.ts
prueba: src/__tests__/el-resumen-del-blog-sale-una-vez.test.ts
prueba: src/__tests__/el-sueldo-en-cero-se-ve-como-se-cuenta.test.ts
prueba: src/__tests__/el-gasto-del-recibo-no-corre-el-dia.test.ts
prueba: src/__tests__/el-filtro-no-deja-oras.test.ts
```

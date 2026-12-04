# Orden 421 — Tres decisiones del dueño (4/12/2026): confirmar la suscripción al blog, el enlace del personal vale hasta cada fiesta, y la secretaria no ve el margen de los platos

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 420** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Son decisiones del dueño, cerradas: no se vuelven a discutir. Los
bloques 2 y 3 son permisos: los revisa Claude línea por línea.

## Bloque 1 — Anotarse en el blog se confirma por correo
Hoy `registrarSuscriptorBlog` (`src/lib/blog/suscriptores.ts` ~108-180) deja al suscriptor `activo: true` en el acto y le
manda la bienvenida. Decisión del dueño: **confirmación por correo**.
- Al anotarse: se guarda con `activo: false`, `confirmado: false` y un `tokenConfirmacion` (`randomUUID()`), y se manda
  **un solo** mail "Confirmá tu suscripción" con el enlace `/api/suscribirse/confirmar?token=…` (ruta nueva, como
  `src/app/api/suscribirse/baja/route.ts`). La pantalla dice "Te mandamos un correo: tocá el enlace para confirmar".
- Al tocar el enlace (función `confirmarSuscriptorBlog`): `activo: true`, `confirmado: true`, `confirmadoAt`, y recién ahí
  la bienvenida y el alta como prospecto en el CRM (lo que hoy pasa al anotarse). Un token usado o inexistente muestra
  "Ese enlace ya no sirve" sin cambiar nada.
- `listarSuscriptoresActivos` (~337-340) exige `confirmado !== false`: los suscriptores que ya están guardados (sin el
  campo) siguen recibiendo como hasta hoy. **No se borra ni se cambia a nadie de los que ya están.**
- Volver a anotarse sin haber confirmado reenvía el mismo enlace (no crea otro suscriptor), con el tope de intentos que ya
  tiene el alta.

## Bloque 2 — El enlace del personal vale hasta cada fiesta
Hoy `accesoVencido` (`src/lib/auth/vigencia-acceso.ts` ~21-33) corta todo enlace sin fecha a los 90 días de creado
(`DIAS_DE_VIGENCIA_POR_DEFECTO`). Decisión del dueño: **vale hasta cada fiesta**.
- Un enlace con `fiestaId` vence cuando termina esa fiesta: el día siguiente a la fecha del evento a las 6:00 de Uruguay
  (la misma regla de la noche de `src/lib/fiesta/dia-del-evento.ts`).
- Un enlace general (sin `fiestaId`) no vence por días: para cada fiesta sirve hasta que esa fiesta termina, con la misma
  regla. `verifyAccesoPersonalToken` (`src/app/actions/accesos-personal.ts` ~123) le pasa a `accesoVencido` la fiesta que
  se está abriendo (función `vigenteParaLaFiesta(acceso, fiesta, ahora)`).
- Si el acceso tiene `fechaVencimiento` propia, manda esa (como hoy).
- Sacá `DIAS_DE_VIGENCIA_POR_DEFECTO`. La orden 417 (bloque 5) pide mostrar el vencimiento en la lista: con esta regla, la
  lista dice "Vale hasta el final de la fiesta del DD/MM" para los de una fiesta y "Vale hasta el final de cada fiesta"
  para los generales.

## Bloque 3 — La secretaria no ve el costo ni el margen de los platos
`puedeVerCostosDeMenus` (`src/app/actions/menus-catering.ts` ~127-140) deja ver `totalDishCost`, `profitMargin` y
`suggestedSellingPrice` con `INSUMOS` o `CONTABILIDAD`, y la secretaria tiene los dos (`src/lib/auth/perfiles.ts` ~60).
Decisión del dueño: **no los ve**. Que pida `GANANCIAS` (o `ADMINISTRACION`); lo usan `getMenus` (~168-180) y `getMenuById`
(~228-236), que ya recortan con `sinCostosMenu`. Lo mismo en las pantallas de Menús: sin el permiso, no muestran esas
columnas (no "$0"). El costo de cada insumo en `src/app/actions/insumos.ts` **no cambia** (lo necesita para compras).

## Qué tiene que comprobar cada prueba
- `src/__tests__/el-blog-se-confirma-por-correo.test.ts`: anotarse → `activo: false` y no se manda la bienvenida;
  confirmar con el token → `activo: true` y se manda; un suscriptor viejo sin `confirmado` sigue en
  `listarSuscriptoresActivos`.
- `src/__tests__/el-enlace-vale-hasta-cada-fiesta.test.ts`: enlace general creado hace 200 días → sirve para una fiesta de
  mañana; enlace de una fiesta del 1/12 → el 2/12 a las 7:00 de Uruguay ya no sirve.
- `src/__tests__/la-secretaria-no-ve-el-margen.test.ts`: perfil secretaria → `getMenus` sin `profitMargin` ni
  `totalDishCost`.

```comprobar
usa: confirmarSuscriptorBlog en src/lib/blog/suscriptores.ts
archivo: src/app/api/suscribirse/confirmar/route.ts
usa: vigenteParaLaFiesta en src/lib/auth/vigencia-acceso.ts
usa: vigenteParaLaFiesta en src/app/actions/accesos-personal.ts
no-usa: DIAS_DE_VIGENCIA_POR_DEFECTO en src/lib/auth/vigencia-acceso.ts
usa: PERMISOS.GANANCIAS en src/app/actions/menus-catering.ts
prueba: src/__tests__/el-blog-se-confirma-por-correo.test.ts
prueba: src/__tests__/el-enlace-vale-hasta-cada-fiesta.test.ts
prueba: src/__tests__/la-secretaria-no-ve-el-margen.test.ts
```

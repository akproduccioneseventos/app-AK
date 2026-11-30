# Orden 381 — La propuesta 1504 vuelve: 14 pruebas de pantalla en rojo

**Para Gemini. UNA sola propuesta.** Tu propuesta 1504 (órdenes 378 B8, 379, 380 y auditoría integral) compila y pasa
Jest, pero la puerta (`npm run "publicar?"`) frena en "La app usada de verdad": **14 archivos de prueba en rojo**, todos
en las páginas públicas. No se fusiona hasta que estén en verde. Leé `docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé".

## Bloque 0 — Arrancá de tu rama y aplicá los arreglos de la revisión de Claude
Seguí en `gemini/orden-379-380-auditoria-30-11` (con la principal fusionada encima) y aplicá los cuatro parches de
`docs/ordenes/381-parches/` con `git am docs/ordenes/381-parches/*.patch`. Traen:
- `src/lib/auth/public-paths.ts`: tu lista `esRutaPrivadaDelEquipo` dejaba **abiertas sin ingreso** `/fiestas/<id>`
  (el `'/fiestas/'` con barra no coincide nunca), `/personal`, `/recepcion`, `/mantenimiento`, `/signup` y `/evento/<id>`.
  El control `src/__tests__/ninguna-pantalla-interna-queda-abierta.test.ts` recorre todas las carpetas: no lo saques.
- `src/app/actions/invoices.ts` (`registerBookingDeposit`): la seña se anotaba con la fecha de hoy aunque se eligiera
  otra. Va `hoyEnUruguay(new Date(data.date))`.
- Título de `/catalogo` sin el "| AK Producciones" repetido; las cuatro llamadas viejas a la IA
  (`src/ai/flows/analyze-decoration-catalog.ts`, `assistant-flow.ts`, `extract-receipt-data.ts`,
  `meeting-intelligence-flow.ts`) vuelven a como están en la principal (agregarles reglas sin pasarlas por `pedirTexto`
  de `src/ai/cerebro.ts` las hace frenar en "las formas que mienten"; si querés mudarlas al cerebro, hacelo entero).
- Motivos escritos (`no pasa nada si falla:` / `no-mira-el-resultado:`) en siete lugares donde ignorar la falla está bien.

## Bloque 1 — /bodas y las páginas por tipo de fiesta en el celular (`tests/e2e/las-paginas-por-tipo-de-fiesta.spec.ts`, `tests/e2e/anda-en-el-celular.spec.ts`)
- A 360 px, los dos botones de arriba ("Simular mi presupuesto" y WhatsApp) quedaron en y≈2300 px: **tienen que verse sin
  bajar** (≤ 745 px) en `/bodas`, `/quinceaneras`, `/cumpleanos`, `/fiestas-empresariales` y `/fiestas-infantiles`.
  Es lo que pedía la 379 ("CTAs arriba del formulario en el celular"). Mirá el orden de las bandas en
  `src/components/landing/EventLandingPage.tsx` (lo tocaste en +280 líneas).
- En `/bodas` los campos `nombre` y `email` del formulario tienen letra menor a 16 px: el celular agranda la pantalla
  al tocarlos. Clase `text-base` (16 px) en esos inputs.
- La prueba pide el texto "Imagen ilustrativa", que la 379 mandó sacar: **en esa línea sí corresponde cambiar la
  prueba** (que exija que NO aparezca).

## Bloque 2 — Portada (`tests/e2e/la-portada-vende-con-confianza.spec.ts`, `tests/e2e/celular-y-tablet-sin-cortes.spec.ts`)
- Desapareció la frase **"Vos disfrutás la fiesta. Nosotros coordinamos los detalles."** (orden 245, título por
  defecto de `src/components/landing/AkDifferenceSection.tsx` ~39). Es un texto que ve
  el cliente y nadie pidió cambiarlo: **volvé a ponerla** (regla "no se cambia lo que ya funciona").
- El botón **"Suscribirme"** del formulario nuevo del blog mide 36-38 px de alto en celular y tablet: mínimo 44 px
  (`src/components/public/SuscripcionBlogForm.tsx`).

## Bloque 3 — Páginas de venta (`tests/e2e/la-app-se-mueve.spec.ts`, `tests/e2e/la-vidriera-de-la-tecnologia.spec.ts`)
- Con la redirección `/public/<tipo>` → página pública (378/380), las pruebas ahora caen en `/quinceaneras`, `/bodas`,
  etc., que **no tienen** la sección `id="servicios"` ni la vidriera `id="vidriera-tecnologica"`
  (`src/components/public/InteractiveTechShowcase.tsx`) que sí tenía `src/app/public/[eventType]/page.tsx`. Al unificar
  no se pierde nada: **sumá las dos a `EventLandingPage.tsx`**, como estaban en `/public/[eventType]`.

## Bloque 4 — Club Uruguay (`tests/e2e/club-uruguay-visita-y-galeria.spec.ts`)
- La página tiene 6 preguntas desplegables (`<details>`) y la estructura verificada pide 4. Si las dos nuevas no las
  pidió ninguna orden, sacalas; si las pidió una orden, nombrala en la propuesta y recién ahí actualizá la prueba.

## Bloque 5 — El simulador no pasa del paso 1 (`tests/e2e/el-simulador-tiene-los-textos-nuevos.spec.ts`)
- Con tu cambio en `src/app/simulador-de-presupuesto/page.tsx` (el campo de adultos ahora guarda `0` mientras se
  escribe y corrige en `onBlur`), la prueba ya no llega a "Paso 2 de 4". Que el botón de continuar tome el valor
  corregido (o volvé a la línea de la principal). **El simulador es lo que vende: probalo a mano a 390 px.**

## Bloque 6 — Geometría de referencia (`tests/e2e/layout-baseline.spec.ts`)
- Los títulos de 9 pantallas se corrieron 8-12 px por el encabezado unificado que pidió la 378. Eso sí es a propósito:
  regenerá la referencia con el comando que indica la prueba, **después** de los bloques 1 a 5.

## Lo que NO hay que hacer
- No cambiar textos comerciales, precios, el reloj del simulador ni el 15%.
- No "arreglar" una prueba para que pase salvo en los dos casos que esta orden marca (Imagen ilustrativa, referencia).

## Qué tiene que comprobar la prueba
Las 14 que fallaban, en verde y sin tocarlas (salvo los dos casos de arriba). Antes de entregar, corré sólo esas:
`node scripts/run-playwright-production.mjs` con los ocho archivos nombrados en los bloques.

```comprobar
prueba: src/__tests__/ninguna-pantalla-interna-queda-abierta.test.ts
usa: hoyEnUruguay(new Date(data.date)) en src/app/actions/invoices.ts
usa: Vos disfrutás la fiesta. Nosotros coordinamos los detalles. en src/components/landing/AkDifferenceSection.tsx
usa: InteractiveTechShowcase en src/components/landing/EventLandingPage.tsx
prueba: tests/e2e/las-paginas-por-tipo-de-fiesta.spec.ts
prueba: tests/e2e/la-vidriera-de-la-tecnologia.spec.ts
archivo: src/components/public/SuscripcionBlogForm.tsx
archivo: src/app/simulador-de-presupuesto/page.tsx
archivo: tests/e2e/club-uruguay-visita-y-galeria.spec.ts
archivo: tests/e2e/layout-baseline.spec.ts
```

## Barrido en toda la app
- Pantallas internas sin ingreso: lo cubre el control nuevo del bloque 0, que recorre todas las carpetas de `src/app`.
- Botones de menos de 44 px en lo público: `tests/e2e/celular-y-tablet-sin-cortes.spec.ts` recorre todas las públicas.

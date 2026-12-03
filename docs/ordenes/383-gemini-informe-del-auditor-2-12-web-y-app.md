# Orden 383 — Informe del auditor externo del 2/12/2026: buscador, blog y lecturas que fallan en silencio

**Para Gemini. UNA sola propuesta, rama nueva `gemini/orden-383` desde la principal recién actualizada.** Si un bloque
se traba, entregá el resto en la misma propuesta y avisá cuál faltó y por qué. Leé `docs/ANTES-DE-ENTREGAR.md` antes de
decir "terminé". **No cambies textos que ve el cliente** salvo donde este documento lo dice con las palabras exactas.

Lo investigó Claude: los nombres de abajo están verificados. No los busques de nuevo; si algo no coincide, avisá.

## Bloque 1 — Un solo post por tema, y los demás redirigen (W1, W2)
Hoy `src/app/sitemap.ts` (líneas ~103-131) "deduplica" las notas por las primeras 4 palabras del slug y se queda con la
más larga: por eso falta `tendencias-mundiales-bodas-quince-salto-uruguay` del sitemap, **pero la página sigue abierta**
y compite en Google con las otras dos (23, 25 y 27/11). Las notas viven en la base (`blog-posts.json`, leídas con
`getBlogPosts()` de `src/app/actions/blog.ts`), no en el repositorio.
- Creá `src/lib/blog/nota-principal.ts` con `claveDeTema(slug)` (la misma regla de las 4 primeras palabras) y
  `notaPrincipalDelTema(notas, slug)`: entre las publicables del mismo tema, **la principal es la más vieja**
  (`publishedAt || createdAt`). Usá `esNotaPublicableEnSitemap` del sitemap (movela a ese archivo).
- `src/app/blog/[slug]/page.tsx`: si la nota pedida no es la principal de su tema → `permanentRedirect('/blog/<principal>')`.
- `src/app/sitemap.ts`: lista sólo principales (reemplaza el dedupe de "la más larga").
- `src/lib/blog-ai-generator.ts`: antes de crear una nota, si ya hay una publicable con la misma `claveDeTema`, no la
  crea (deja registro "ya existe una nota de ese tema") — así no vuelve a pasar.
- `lastModified` de cada nota ya es `updatedAt || publishedAt || createdAt`: no se toca. El mapa fijo de fechas de las
  páginas (líneas ~35-59) queda, pero **las páginas que tocás en esta orden llevan la fecha de esta entrega** en vez de
  las viejas de junio y octubre.

## Bloque 2 — Un slug que cambia deja su redirección (W11)
Hoy no existe ningún mecanismo (`next.config.js` sólo redirige `/public/blog`). Donde se guarda una nota editada
(`src/app/actions/blog.ts`, la función que actualiza), si el `slug` cambia, agregá el viejo a `slugsAnteriores: string[]`
de la nota. En `src/app/blog/[slug]/page.tsx`, si no se encuentra el slug, buscá una nota cuyo `slugsAnteriores` lo
incluya y `permanentRedirect` a la actual. Recién si tampoco está, `notFound()`.

## Bloque 3 — Títulos sin "…" y descripciones de hasta 155 (W3, W4)
- `recortarTituloSeo` (en `src/app/blog/[slug]/page.tsx`, línea ~33) corta en 42 y agrega "…". Mudala a
  `src/lib/seo/recortar.ts` como `recortarTituloSeo(t, max = 60)`: corta en el último espacio, **sin puntos
  suspensivos**, y quita un conector final suelto (de, y, o, con, para, versus, en, a, :). El máximo cuenta el sufijo
  que agrega el template de `src/app/layout.tsx` (líneas ~67-69): el título completo de la pestaña no pasa de 60.
- `recortarDescripcionSeo(t, max = 155)` en el mismo archivo, cortando en el final de una oración o palabra.
- Aplicalas en: `src/app/blog/[slug]/page.tsx` (hoy la descripción es `post.excerpt` sin límite), `src/app/page.tsx`
  (`DEFAULT_SEO_DESCRIPTION`, ~176 caracteres), `src/app/bodas/page.tsx` (~196), y en
  `createEventLandingMetadata` de `src/lib/seo/event-landing.ts` (cubre `/quinceaneras`, `/cumpleanos`, `/fiestas`).
  **No reescribas los textos**: se recortan solos.
- En `src/lib/blog-ai-generator.ts`, al guardar una nota nueva el `excerpt` ya sale recortado con la misma función.

## Bloque 4 — Datos estructurados que faltan (W5)
Ya existen y nadie los usa: `src/components/seo/ArticleJsonLd.tsx` y `src/components/seo/BreadcrumbJsonLd.tsx`.
- `src/app/blog/[slug]/page.tsx`: `ArticleJsonLd` (BlogPosting: título, fecha, autor "AK Producciones", imagen) y
  `BreadcrumbJsonLd` (Inicio → Blog → nota).
- `src/app/bodas/page.tsx` y las páginas por servicio de la orden 380 bloque 5 que no tengan `ServiceJsonLd`
  (`src/components/seo/ServiceJsonLd.tsx`): agregarlo. FAQPage ya está en `EventLandingPage.tsx`: no lo dupliques.
- **No agregues Review ni AggregateRating** (no hay reseñas mostradas en la página: sería prometer algo que no se ve).

## Bloque 5 — El simulador siempre trae un H1 en el HTML (W6)
`src/app/simulador-de-presupuesto/page.tsx`: el único `<h1>` ("Tu presupuesto en 2 minutos.", línea ~2001) está
dentro del hero de bienvenida, que no se dibuja cuando se entra directo al paso 1. Cuando el hero no está, el título
"Armá tu presupuesto" de arriba del paso pasa a ser `<h1 data-testid="simulador-h1-paso">` (hoy no lo es). **Mismo
texto, sólo cambia la etiqueta.**
Tiene que haber exactamente un `<h1>` en el HTML que devuelve el servidor, entrando con y sin hero.
`/simulador-ak` queda como está (canonical al principal y fuera del sitemap: está bien).

## Bloque 6 — Los años se cuentan solos desde el 8/8/2018 (W7; completa la orden 349 bloque 6)
Decisión del dueño del 25/11: "+200 fiestas" y "8 años" se cuentan solos, inicio **8/8/2018**. No hay código que lo haga:
- `src/lib/empresa/antiguedad.ts`: `aniosDeAk(hoy = hoyEnUruguay())` (años cumplidos desde 2018-08-08).
- `public/llms.txt` es fijo y dice "Fundación: 9 de marzo de 2019" y "8 años": pasalo a una ruta
  `src/app/llms.txt/route.ts` que arme el mismo texto con `aniosDeAk()` y diga "Desde agosto de 2018" (borrá el
  archivo de `public/`). Buscá sin distinguir mayúsculas "años organizando", "+8 años", "+7 años", "8 años" en `src/`
  y cambiá el número fijo por `aniosDeAk()` (el texto alrededor no se toca).

## Bloque 7 — Imágenes con texto alternativo y más livianas (W9, W10)
- El logo ya tiene `alt` (el componente del logo no se toca). La imagen sin `alt` de cada página es otra: encontrala
  con la prueba de abajo y ponele un `alt` que describa la foto (o `alt=""` si es decorativa).
- `public/media/catalogo-servicios/`: las imágenes de más de 500 KB pasalas a `.webp` (calidad 80, ancho máximo 1600) y
  actualizá las referencias. Las de arriba de la portada con `priority`; el resto con carga diferida (`next/image` ya
  lo hace por defecto: no le pongas `priority` a las de abajo).

## Bloque 8 — Las alertas no cuentan fiestas pasadas ni de prueba (A4)
`getAlertasGlobales` (`src/app/actions/alertas.actions.ts`, línea ~29) sólo saca `generadoDesdeHistorico` y
`esFiestaDemo`. La campana mostraba "Falta seña" de una fiesta de mayo y de "Evento de PRUEBA FUNCIONAL 28NOV".
- `esFiestaDePrueba(f)` en `src/lib/events/event-ordering.ts` (al lado de `esFiestaDemo`): id que empieza con `e2e_`
  o `prueba_`, o nombre con la palabra "prueba" (sin distinguir mayúsculas, palabra entera). Usala en
  `getAlertasGlobales` y en la sección de demos de `/eventos` (`src/app/(app)/eventos/page.tsx`, ~188-214), que hoy
  sólo junta `esFiestaDemo`. **No la uses en cobros, facturas ni contabilidad.**
- Fiestas con fecha anterior a `hoyEnUruguay()`: **sólo** quedan las alertas de plata que se cobra (saldo o cuota
  pendiente). "Falta seña", preparación y demás, no. Fiestas sin fecha: quedan, como hoy.

## Bloque 9 — Una lectura que falla no se muestra como "cero" (A7, A3, A1)
`readData` (`src/lib/data-service.ts`) **no tira error**: si falla o pasa el tope de 8 s devuelve el valor por defecto
marcado (se ve con `esLecturaFallida` de `src/lib/marca-de-lectura.ts`). Por eso un `.catch(() => ({}))` pegado a
`readData` nunca corre y la falla se muestra como vacío.
- `getEstadoConexiones` (`src/app/actions/conexiones-estado.actions.ts`, ~111-121): si alguna lectura es fallida,
  devolvé la lista con `lecturaIncompleta: true`, y `src/components/settings/panels/sincronizaciones.tsx` (~183) muestra
  "No se pudo leer el estado de las conexiones. Probá de nuevo." en vez de "Estado real de las 0 integraciones".
- `/pagos-rapidos` (`src/app/(app)/pagos-rapidos/page.tsx`): si las cargas fallan o vuelven vacías, la pantalla dice
  qué pasó ("No hay cobros pendientes" o "No se pudieron leer los cobros. Probá de nuevo." con botón), nunca queda
  vacía con sólo la barra.
- Vigilante de noche (`ejecutarVigilanteNoche`, `src/lib/agentes/motor-agentes.ts` ~600-621): antes de anotar el error,
  **un reintento** de la lectura que falló; y el mensaje dice cuál falló (fiestas o inventario) y si fue por tiempo.
  Para eso `readDataConDetalle` ya trae el motivo: usalo.

## Bloque 10 — Saber dónde se va el tiempo al cargar (A2)
Las pantallas `/eventos`, `/empleados` y `/mi-dia` tardan 13-16 s según el auditor, y **todavía no se midió por qué**.
No cambies cómo se lee hasta tener el número. En `readDataConDetalle` (`src/lib/data-service.ts` ~175), cuando una
lectura tarda más de 3 s, anotá en `lecturas-lentas.json` (con `mutateGenericJsonArray`, tope 200 renglones) el archivo,
la duración y la hora, y mostralo en la pantalla de salud del sistema que ya existe. Con eso Claude decide el arreglo.

## Bloque 11 — El enlace viejo del blog en lo que se publica (A5)
El generador ya usa `/blog/<slug>`, pero las propuestas guardadas antes traen `https://akproducciones.uy/public/blog/`.
En el lugar donde se arma o se publica el texto para redes (`src/lib/presencia-digital/publicador.ts`), reemplazá
`/public/blog/` por `/blog/` antes de mostrar y antes de publicar.

## Lo que NO se toca
- A6 y A9 (pocas fiestas, gráficos "sin datos") y A8 (cédulas en blanco): son los datos, por la decisión del dueño de
  empezar 2027 de cero y la orden 311. No cambies nada.
- W8 (`www`) y W12 (Search Console) los hace el dueño fuera de la app.
- El enlace chico a Sofía en el simulador, el reloj, los textos del simulador y la portada.

## Barrido en toda la app
- **Pregunta 258** (lectura con `.catch` que nunca corre): 38 lugares en 13 archivos —
  `social-gallery.ts`, `creador-anuncios.ts`, `crm.ts`, `seo-posicionamiento.ts`, `conexiones-estado.actions.ts`,
  `api/meta/webhook/route.ts`, `api/health/route.ts`, `automatico/tareas-automaticas.ts`,
  `presencia-digital/publicador.ts`, `presencia-digital/resenas-seguimiento.ts`, `whatsapp/asistente-de-prospectos.ts`,
  `whatsapp/quien-es-prospecto.ts`, `social-media/clasificador-comentarios.ts`. Recorrelos todos: donde el vacío se
  **muestra** (un número, "no hay", "conectado") o **decide algo** (quién es prospecto, si se publica, si se contesta),
  hay que mirar `esLecturaFallida` y no seguir como si estuviera vacío. Donde el vacío no cambia nada, sacá el `.catch`
  muerto. Lista lo que hiciste en cada uno en la descripción de la propuesta. Lo que decide plata o permisos, listalo y no lo cambies: lo hace Claude.
- **Pregunta 259** (alertas y contadores con fiestas de prueba o pasadas): además de `getAlertasGlobales`, revisá
  `src/app/actions/centro-de-control.ts` (`paraTuOk`) y `getAlertasPorFiesta`, con la misma regla del bloque 8.
- **Pregunta 260** (títulos y descripciones): todo `generateMetadata` / `metadata` de las páginas públicas de
  `src/lib/seo/paginas-publicas.ts` pasa por las dos funciones del bloque 3. El escaneo encontró además
  `src/app/catalogo/[tipo]/layout.tsx` y `src/app/landing/[slug]/page.tsx` (dos lugares): también van.

## Qué tiene que comprobar cada prueba (el resultado, no el ingrediente)
- `src/__tests__/el-blog-tiene-una-nota-por-tema.test.ts`: con tres notas del mismo tema, el sitemap lista sólo la más
  vieja y la página de las otras dos redirige a ella; con un slug viejo en `slugsAnteriores`, redirige.
- `src/__tests__/los-titulos-no-se-cortan-con-puntos.test.ts`: con el título real "Menú formal versus islas de finger
  food: …" ningún título termina en "…" ni pasa de 60 con el sufijo; ninguna descripción pasa de 155.
- `src/__tests__/las-alertas-no-cuentan-pruebas-ni-pasadas.test.ts`: una fiesta de mayo sin seña no da alerta; una de
  mayo con saldo pendiente sí; "Evento de PRUEBA FUNCIONAL" no da alertas.
- `src/__tests__/una-lectura-fallida-no-es-cero.test.ts`: con `readData` devolviendo lectura fallida, `getEstadoConexiones`
  trae `lecturaIncompleta: true`; el vigilante reintenta una vez.
- `tests/e2e/la-web-se-lee-bien-en-google.spec.ts`: pidiendo el HTML del servidor (`request.get`, sin JavaScript),
  `/simulador-de-presupuesto` tiene exactamente un `<h1>`; `/llms.txt` dice "Desde agosto de 2018" y no dice "2019";
  en `/`, `/bodas` y `/blog` toda `<img>` tiene `alt`; una nota trae `"@type":"BlogPosting"` y `"BreadcrumbList"`.

```comprobar
archivo: src/lib/blog/nota-principal.ts
usa: notaPrincipalDelTema en src/app/sitemap.ts
usa: notaPrincipalDelTema en src/app/blog/[slug]/page.tsx
usa: claveDeTema en src/lib/blog-ai-generator.ts
usa: slugsAnteriores en src/app/actions/blog.ts
archivo: src/lib/seo/recortar.ts
usa: recortarDescripcionSeo en src/app/blog/[slug]/page.tsx
usa: recortarDescripcionSeo en src/lib/seo/event-landing.ts
usa: recortarDescripcionSeo en src/app/page.tsx
usa: recortarDescripcionSeo en src/app/bodas/page.tsx
usa: ArticleJsonLd en src/app/blog/[slug]/page.tsx
usa: BreadcrumbJsonLd en src/app/blog/[slug]/page.tsx
usa: ServiceJsonLd en src/app/bodas/page.tsx
archivo: src/lib/empresa/antiguedad.ts
archivo: src/app/llms.txt/route.ts
usa: simulador-h1-paso en src/app/simulador-de-presupuesto/page.tsx
usa: esFiestaDePrueba en src/app/actions/alertas.actions.ts
usa: esFiestaDePrueba en src/app/(app)/eventos/page.tsx
usa: lecturaIncompleta en src/app/actions/conexiones-estado.actions.ts
usa: lecturaIncompleta en src/components/settings/panels/sincronizaciones.tsx
usa: No se pudieron leer los cobros en src/app/(app)/pagos-rapidos/page.tsx
usa: readDataConDetalle en src/lib/agentes/motor-agentes.ts
usa: lecturas-lentas.json en src/lib/data-service.ts
usa: /blog/ en src/lib/presencia-digital/publicador.ts
prueba: src/__tests__/el-blog-tiene-una-nota-por-tema.test.ts
prueba: src/__tests__/los-titulos-no-se-cortan-con-puntos.test.ts
prueba: src/__tests__/las-alertas-no-cuentan-pruebas-ni-pasadas.test.ts
prueba: src/__tests__/una-lectura-fallida-no-es-cero.test.ts
prueba: tests/e2e/la-web-se-lee-bien-en-google.spec.ts
```

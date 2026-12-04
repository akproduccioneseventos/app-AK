# Orden 425 — Robot, vuelta 62 (4/12/2026): los datos de las caras de todos los invitados viajan a cualquiera con el enlace del muro

**Para Gemini. Va en la MISMA propuesta que las órdenes 383 a 424** (rama `gemini/orden-383`). Leé
`docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé". Lo investigó Claude y está confirmado en el código. Es quién ve qué:
lo revisa Claude línea por línea.

## Bloque 1 — Los números de las caras no salen de la app
`getPublicSocialEvent` (`src/app/actions/social-gallery.ts` ~455-466, sin clave) devuelve `toPublicSocialEvent`, que incluye
`carasIndexadas` con el `vector` de cada cara (`src/lib/social-fiesta/public-event.ts` ~103-106; el tipo `CaraEnFoto` en
`src/lib/caras/agrupar-caras.ts` ~27-38): cualquiera con el enlace del muro se lleva los datos biométricos de todos los
invitados indexados. Los usan dos pantallas:
- `src/app/evento/galeria/[fiestaId]/page.tsx` (~118-130) para el "Buscarme": ya existe `buscarmeEnLaGaleria`
  (`src/app/actions/social-gallery.ts` ~2295), que compara la selfie en el servidor. Que la pantalla use **sólo** eso y deje
  de recibir las caras.
- `src/app/evento/album/[fiestaId]/page.tsx` (~203-208) arma la grilla de personas con `agruparEnPersonas` en el navegador.
  Pasalo al servidor: una acción `personasDelAlbum(fiestaId)` que agrupa allá y devuelve, por persona, sólo el id, la foto
  de muestra y la lista de `fotoId` (sin vectores). Las mismas reglas que hoy (`modoCaras === 'apagado'` → lista vacía).
- `toPublicSocialEvent` deja de mandar `carasIndexadas` (como mucho un `hayCaras: boolean` para mostrar el botón).
No cambies cómo se indexan las caras ni el "Buscarme" que ya anda; sólo dónde se comparan.

## Barrido en toda la app
- **Pregunta 386** (datos de personas que sólo se necesitan para un cálculo, mandados al navegador para que calcule
  allá): buscá en `src/lib/social-fiesta/public-event.ts`, `src/lib/fiesta/recortar-para-afuera.ts` y las acciones públicas
  de `src/app/actions/` los campos `vector`, `embedding`, `caras`, `telefono`, `email` que viajan en respuestas sin sesión.
  Permisos: listalo, lo revisa Claude.

## Qué tiene que comprobar la prueba
- `src/__tests__/las-caras-no-salen-de-la-app.test.ts`: fiesta con caras indexadas y modo encendido →
  `getPublicSocialEvent` no trae ningún `vector`; `personasDelAlbum` trae personas con `fotoId` y sin `vector`.

```comprobar
usa: personasDelAlbum en src/app/evento/album/[fiestaId]/page.tsx
no-usa: setCaras(f.carasIndexadas); en src/app/evento/galeria/[fiestaId]/page.tsx
no-usa: : (fiesta.socialGallerySettings?.carasPreparadas || fiesta.carasIndexadas?.length ? fiesta.carasIndexadas : undefined), en src/lib/social-fiesta/public-event.ts
usa: personasDelAlbum en src/app/actions/social-gallery.ts
prueba: src/__tests__/las-caras-no-salen-de-la-app.test.ts
```

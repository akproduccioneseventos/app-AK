# Orden 382 — Terminar todo lo que falta (156 órdenes a medias, 427 líneas)

**Para Gemini. UNA sola propuesta**, rama nueva `gemini/orden-382` desde la principal recién actualizada
(`git fetch origin main ; git checkout -b gemini/orden-382 origin/main`). Pedido del dueño, 2/12/2026: *"pasá todo lo que falta"*.

La lista de abajo la sacó `node scripts/ordenes-cumplidas.mjs` sobre la principal del 2/12. **Cada renglón es una línea del
bloque `comprobar` de una orden que todavía no se cumple.** El trabajo termina cuando ese comando dice HECHA en todas
(salvo las que se cierran con el paso 3). Leé `docs/ANTES-DE-ENTREGAR.md` antes de decir "terminé".

## Cómo se resuelve cada renglón (en este orden)

1. **Mirá si la función ya existe en otro lugar.** Desde las órdenes 284 y 321 la app se reorganizó (de 382 a ~180
   pantallas, todo en paneles y solapas). Muchos `usa: X en <pantalla>` fallan porque la pantalla se mudó y la función
   está viva en el panel nuevo. Buscá `X` sin distinguir mayúsculas en `src/`. Si está **en código que corre** en la
   pantalla que la reemplazó, actualizá **sólo la ruta** de esa línea en la orden (el nombre buscado no se cambia).
2. **Si no existe, programala** como la pide el bloque de esa orden, en la pantalla que hoy cumple esa función, con su prueba.
   - `no-usa:` = hay que **sacar** esa forma del código (no la línea de la orden).
   - `bloque sin comprobación` = el bloque está programado o no: si está, sumá su línea `usa:`/`prueba:` al
     `comprobar` de esa orden; si no está, programalo y sumá la línea.
   - `prueba:` que falta = escribí la prueba que mire el **resultado** (no el nombre del código). Una prueba que da verde
     con la función apagada no sirve.
3. **Si lo que pide quedó descartado por una decisión del dueño** (lista "Decisiones del dueño ya tomadas" en `CLAUDE.md`:
   por ejemplo, el cliente no elige fotos, no hay karaoke, sin realidad aumentada vieja, sin garantías ni 24/7), **no lo
   programes**: listalo en la descripción de la propuesta con la decisión que lo descarta. Claude cierra esa orden.

## Prioridad (si no llegás a todo, entregá igual en la misma propuesta y decí qué faltó)

1. **Plata, cobros, comida y permisos primero**, con más cuidado: 112, 120, 122, 139, 142, 183, 198, 209, 247, 249, 251,
   252, 276, 278, 279, 301, 49, 54, 65, 66. Toda acción que toque plata pasa `el-candado-de-la-plata.test.ts` y, si guarda
   plata o comida, lleva su prueba de ida y vuelta en `tests/firebase/` (regla de `CLAUDE.md`).
2. **Lo que ve el cliente, el invitado o el prospecto**: 245, 243, 277, 314, 297, 347, 378, 263, 262, 136, 117, 330, 189.
3. **Todo lo demás**, de la orden más nueva a la más vieja.

## Lo que NO hay que hacer

- **No borrar líneas de `comprobar` para que dé HECHA**, ni cambiar el nombre buscado por otro que sí aparece. Sólo se
  cambia la ruta cuando la pantalla se mudó (paso 1).
- No tocar textos comerciales, precios, el reloj del simulador, el 15% ni lo que el dueño ya decidió.
- No tocar tu propuesta 1505 (AK Editor v2.1): Claude la está revisando aparte.
- No subir datos de la corrida (`data/`, `src/data/`): `npm run limpiar:corrida` antes de cada commit.

## Antes de entregar

`npx tsc --noEmit`, `npx jest`, `npm run test:rules`, `npm run check:acentos`, `node scripts/ordenes-cumplidas.mjs`
(pegá en la propuesta cuántas siguen en FALTA y por qué) y las pruebas de navegador nuevas en verde.

```comprobar
archivo: src/app/(app)/settings/asistente/page.tsx
usa: MultiAgentWidget en src/app/(app)/asistente/page.tsx
usa: toggleMicDictado en src/app/(app)/empresa/configurador-reunion/page.tsx
```

## La lista completa (por orden)

### 102-el-asistente-que-se-anticipa.md
- archivo: src/app/(app)/settings/asistente/page.tsx
- usa: MultiAgentWidget en src/app/(app)/asistente/page.tsx

### 104-lo-que-codex-marco-en-la-1240-y-sigue.md
- no-usa: invitadosAdultos || Number(fiesta.configuracion?.invitadosEstimados) en src/app/(app)/fiestas/nueva/catering/hoja-de-cocina/page.tsx
- no-usa: .slice(0, 6) en src/app/(app)/fiestas/nueva/orden-de-evento/page.tsx
- no-usa: void persistItemPatch en src/app/(app)/fiestas/nueva/carga-operativa/page.tsx

### 106-la-reunion-de-venta-que-impresiona.md
- usa: toggleMicDictado en src/app/(app)/empresa/configurador-reunion/page.tsx
- usa: handleVerSalonDecorado en src/app/(app)/empresa/configurador-reunion/page.tsx
- usa: aplicarFraseArmado en src/app/(app)/empresa/configurador-reunion/page.tsx
- usa: idDeYoutube en src/app/(app)/empresa/configurador-reunion/page.tsx
- usa: createDemoFiesta en src/app/(app)/empresa/configurador-reunion/page.tsx
- usa: calcularNitidez en src/app/evento/social/[fiestaId]/page.tsx

### 110-devolucion-de-la-1249.md
- usa: reproducirVozReal en src/app/(app)/empresa/configurador-reunion/page.tsx

### 112-cobros-y-cierre-de-auditoria-con-evidencia.md
- usa: updateCuotaEstado en src/app/(app)/fiestas/nueva/plan-pagos/page.tsx

### 117-video-para-cada-invitado-y-lo-que-falta.md
- usa: guardarVideoParaInvitados en src/app/portal-cliente/[id]/videos-invitados/page.tsx
- usa: /evento/bienvenida/ en src/app/(app)/fiestas/nueva/entretenimiento/page.tsx
- usa: SpeechRecognition en src/app/(app)/empresa/configurador-reunion/page.tsx

### 118-frontera-general-de-fiestas.md
- usa: getFiestaById en src/app/(app)/fiestas/nueva/configuracion/page.tsx

### 120-cobros-gastos-planes-y-saldos.md
- usa: savePlanDePagos en src/app/(app)/fiestas/nueva/plan-pagos/page.tsx

### 121-devolucion-de-la-1259.md
- usa: /evento/bienvenida/ en src/app/(app)/fiestas/nueva/entretenimiento/page.tsx
- usa: videosParaInvitadosActivo en src/app/(app)/fiestas/nueva/portal-cliente/page.tsx

### 122-campos-sensibles-compras-e-instagram.md
- usa: updateShoppingListStatus en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx

### 123-barra-y-escala-del-salon.md
- usa: saveSalonLayoutTemplate en src/app/(app)/fiestas/nueva/invitados/layout/page.tsx

### 124-guardado-concurrente-y-enlace-de-galeria.md
- usa: updateConfiguracionFiestaActual en src/app/(app)/fiestas/nueva/configuracion/page.tsx

### 125-fotos-reales-y-contacto-publico.md
- usa: getFallbackServicePhoto en src/app/presentacion-led/slides/categoria-servicios-slide.tsx

### 127-catering-fotos-con-referencia-comprobada.md
- usa: getCateringDishImage en src/app/(app)/empresa/menus/catalogo/page.tsx

### 135-ia-conserva-tareas-voz-y-control.md
- usa: ejecutarAgenteManual en src/app/(app)/settings/agentes-autonomos/page.tsx

### 136-entregas-oficiales-en-el-portal.md
- archivo: src/app/portal-cliente/[id]/fotos-video/page.tsx
- usa: getFiestaForPortalSession en src/app/portal-cliente/[id]/fotos-video/page.tsx

### 137-video-vida-reemplazo-y-carga-deshabilitada.md
- usa: getLifeStoryVideoPhotos en src/app/(app)/fiestas/nueva/video-vida/page.tsx

### 139-compras-convierten-cantidades-y-stock.md
- usa: consolidarCompras( en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx
- usa: consolidarCompras en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx
- usa: consolidarCompras en src/app/(app)/fiestas/nueva/resumen-planificacion/page.tsx

### 142-personal-recibos-centavos-reemplazo-fecha.md
- archivo: src/app/(app)/fiestas/nueva/personal/recibos/page.tsx
- usa: calculateSalaryBreakdown en src/app/(app)/fiestas/nueva/personal/recibos/page.tsx
- usa: calculateSalaryBreakdown en src/app/(app)/fiestas/nueva/personal/recibos/page.tsx

### 147-qr-descargado-que-lea-el-lector-de-la-app.md
- usa: qrConZonaBlanca en src/app/(app)/fiestas/nueva/invitados/page.tsx
- usa: qrConZonaBlanca en src/app/(app)/fiestas/nueva/pagina-web/page.tsx

### 148-video-vida-no-confundir-error-con-galeria-vacia.md
- usa: lectura.estado en src/app/(app)/fiestas/nueva/video-vida/page.tsx

### 149-ia-arranque-y-respaldo-de-la-fiesta-correcta.md
- usa: generateWithGeminiFallback en src/ai/flows/multiagent-flow.ts

### 153-google-estado-real-de-conexion.md
- usa: getGoogleWorkspaceDashboard en src/app/(app)/settings/google-workspace/page.tsx

### 154-conexiones-y-redes-sin-vacios-falsos.md
- usa: getEstadoConexiones en src/app/(app)/settings/sincronizaciones/page.tsx

### 156-recorridos-independientes-sin-falsos-exitos.md
- usa: deleteInvitationTemplate en src/app/(app)/settings/templates/invitaciones/page.tsx
- usa: getControlTowerData en src/app/control-tower/page.tsx
- usa: getAllFiestasPreparationScores en src/app/control-tower/preparacion/page.tsx
- usa: runSmartAutomations en src/app/control-tower/automatizaciones/page.tsx
- usa: getCommercialFollowups en src/app/control-tower/comercial/page.tsx
- usa: getPostEventOpportunities en src/app/control-tower/post-fiesta/page.tsx

### 161-configurador-reintento-respuesta-perdida.md
- usa: savePresupuesto en src/app/(app)/empresa/configurador-reunion/page.tsx

### 164-gemini-plantillas-reintento-y-decoracion-legible.md
- usa: saveInvitationTemplate en src/app/(app)/settings/templates/invitaciones/page.tsx
- usa: showFeedbackForm en src/app/portal/[fiestaId]/decoracion/page.tsx

### 165-gemini-fecha-portal-y-recibo-parcial.md
- usa: uploadPhysicalContract en src/app/(app)/fiestas/nueva/gestion-documental/contrato-servicio/page.tsx

### 166-gemini-compras-revision-automatica-y-hora-del-personal.md
- usa: updateShoppingListStatus en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx
- usa: runSmartAutomations en src/app/control-tower/automatizaciones/page.tsx

### 167-gemini-reportes-compartir-y-material-del-cliente.md
- archivo: src/app/(app)/customers/reporte/page.tsx
- usa: handleShare en src/app/(app)/customers/reporte/page.tsx
- archivo: src/app/(app)/fiestas/nueva/gestion-costos-rentabilidad/reporte/page.tsx
- usa: handleShare en src/app/(app)/fiestas/nueva/gestion-costos-rentabilidad/reporte/page.tsx
- archivo: src/app/portal-cliente/[id]/fotos-video/page.tsx
- usa: getSocialPosts en src/app/portal-cliente/[id]/fotos-video/page.tsx
- archivo: src/app/(app)/fiestas/nueva/gestion-costos-rentabilidad/reporte/page.tsx
- usa: getProfitAndLossData en src/app/(app)/fiestas/nueva/gestion-costos-rentabilidad/reporte/page.tsx

### 168-gemini-barrido-de-las-formas-de-codex-129-130.md
- archivo: src/app/(app)/fiestas/nueva/carga-operativa/pdf/page.tsx

### 170-gemini-musica-opcional-dj-y-pantalla-tragos-listos.md
- usa: saveListaMusica en src/app/portal-cliente/[id]/musica/page.tsx

### 176-gemini-portada-vogue-ortografia-y-codex-133.md
- usa: +200 en src/components/landing/StatsSection.tsx

### 177-gemini-portada-nueva-plan-argon.md
- usa: Exclusivo con IA en src/components/public/InteractiveTechShowcase.tsx
- usa: +200 en src/components/landing/StatsSection.tsx

### 178-gemini-hoja-cocina-cabecera-impresa.md
- archivo: src/app/(app)/fiestas/nueva/catering/hoja-de-cocina/page.tsx
- usa: armarHojaDeCocina en src/app/(app)/fiestas/nueva/catering/hoja-de-cocina/page.tsx
- usa: cabecera-documento en src/app/(app)/fiestas/nueva/catering/hoja-de-cocina/page.tsx
- usa: cabecera-documento en src/app/(app)/fiestas/nueva/gestion-documental/contrato-servicio/page.tsx
- usa: cabecera-documento en src/app/(app)/fiestas/nueva/personal/recibos/page.tsx

### 179-gemini-devolucion-176-177-y-ia-gratis-mas-nueva.md
- usa: gemini-3.8-flash en src/ai/genkit.ts
- usa: gemini-3.8-flash en src/app/actions/settings.ts

### 18-lo-que-le-falta-a-la-web.md
- usa: CompartirArticulo en src/app/public/blog/[slug]/page.tsx

### 180-gemini-menu-por-perfil-y-galeria-vogue.md
- usa: permiso: PERMISOS.CONTABILIDAD en src/components/main-nav.tsx
- usa: getMisPermisos en src/app/(app)/empresa/page.tsx

### 181-gemini-puerta-sin-senal-mi-mesa-extras-y-presupuesto.md
- usa: ak_checkin_pendientes_ en src/app/(app)/fiestas/nueva/invitados/checkin-scanner/page.tsx

### 182-gemini-reorganizacion-pestanas-portal-marketing.md
- usa: Campañas y anuncios en src/app/marketing/page.tsx
- no-usa: Nuevo Lead / Contacto en src/app/(app)/admin/page.tsx
- no-usa: Marketing 360 en src/app/(app)/admin/page.tsx

### 183-gemini-sueldos-por-fiesta-solo-con-permiso.md
- usa: PERMISOS.SUELDOS en src/app/(app)/fiestas/nueva/personal/recibos/page.tsx

### 186-gemini-agenda-recordatorio-whatsapp-local.md
- archivo: src/app/(app)/contabilidad/crm/agenda/page.tsx
- usa: toWhatsAppDigits en src/app/(app)/contabilidad/crm/agenda/page.tsx

### 189-gemini-novedades-elegidas-por-el-dueno.md
- usa: hayPresupuestoParaIA en src/app/actions/games.actions.ts
- usa: armarMesasInteligente en src/app/(app)/fiestas/nueva/invitados/page.tsx

### 190-gemini-asistente-por-llamada-para-cada-perfil.md
- usa: apodo en src/app/(app)/settings/agentes-autonomos/page.tsx
- usa: hablar=1 en src/app/manifest.ts

### 193-gemini-barrido-de-todas-las-preguntas.md
- usa: hoyEnUruguay en src/app/(app)/fiestas/nueva/plan-pagos/page.tsx

### 194-gemini-lo-confirmado-de-la-auditoria-del-20-10.md
- no-usa: npsScore >= 9 && en src/app/(app)/settings/feedback/page.tsx

### 195-gemini-cola-puerta-no-pierde-escaneos.md
- archivo: src/app/(app)/fiestas/nueva/invitados/checkin-scanner/page.tsx
- usa: sincronizarCola en src/app/(app)/fiestas/nueva/invitados/checkin-scanner/page.tsx

### 198-respuesta-del-guardado-sin-plata-ajena.md
- usa: saveFiesta en src/app/(app)/fiestas/nueva/pagina-web/page.tsx

### 202-gemini-devolucion-1341-y-dos-trampas-viejas.md
- usa: generarEscenaAutomatica( en src/app/(app)/fiestas/nueva/invitados/layout/page.tsx

### 203-gemini-devolucion-1343.md
- no-usa: // ak_checkin_pendientes_ en src/app/(app)/fiestas/nueva/invitados/checkin-scanner/page.tsx

### 206-gemini-la-fecha-de-la-fiesta-no-se-corre-un-dia.md
- usa: parseEventDate en src/app/(app)/fiestas/nueva/tareas/client.tsx

### 207-gemini-barrido-completo-de-las-26-preguntas.md
- usa: EventSelectionRequired en src/app/(app)/fiestas/nueva/gestion-documental/page.tsx
- usa: tabParam en src/app/(app)/fiestas/nueva/en-vivo/page.tsx

### 209-consumidores-personal-proveedor.md
- usa: syncFiestaFromBudget en src/app/(app)/fiestas/nueva/configuracion/page.tsx

### 223-gemini-barra-contraste-pantalla-listo.md
- usa: /tecnologia en tests/e2e/barra-listo-contraste.spec.ts

### 224-gemini-factura-ausente-no-carga-infinita.md
- no-usa: if (isLoading || !fiesta) en src/app/(app)/fiestas/nueva/carta-tragos/page.tsx
- no-usa: if (isLoading || !fiesta) en src/app/(app)/fiestas/nueva/carteleria/page.tsx
- no-usa: if (isLoading || !fiesta) en src/app/(app)/fiestas/nueva/menu-mesa/page.tsx
- no-usa: if (isLoading || !fiesta) en src/app/(app)/fiestas/nueva/invitados/page.tsx
- no-usa: if (isLoading || !fiesta) en src/app/(app)/fiestas/nueva/muro-social/page.tsx
- no-usa: if (isLoading || !fiesta) en src/app/(app)/fiestas/nueva/en-vivo/page.tsx
- no-usa: if (isLoading || !fiesta) en src/app/(app)/fiestas/nueva/modulo-invitado/page.tsx
- no-usa: if (isLoading || !fiesta) en src/app/(app)/fiestas/nueva/pantallas-totem/page.tsx
- no-usa: if (isLoading || !fiesta) en src/app/(app)/fiestas/nueva/gestion-documental/page.tsx
- no-usa: if (loading || !presentacion || !catalogo) en src/app/(app)/settings/contenido-publico/page.tsx
- no-usa: if (isLoading || !settings) en src/app/(app)/settings/contratos/clausulas/page.tsx
- no-usa: if (isLoading || !settings) en src/app/(app)/settings/whatsapp/page.tsx
- no-usa: if (isLoading || !templates) en src/app/(app)/settings/whatsapp-templates/page.tsx

### 226-gemini-devolucion-1353-quinta-vuelta.md
- usa: /fiestas/nueva/carta-tragos en tests/e2e/las-pantallas-no-quedan-cargando.spec.ts

### 227-gemini-fondo-claro-y-falla-no-es-ausencia.md
- usa: /catalogo/ en tests/e2e/barra-listo-contraste.spec.ts
- usa: getFiestaParaPantalla en src/app/(app)/fiestas/nueva/carta-tragos/page.tsx
- usa: getFiestaParaPantalla en src/app/(app)/fiestas/nueva/carteleria/page.tsx
- usa: getFiestaParaPantalla en src/app/(app)/fiestas/nueva/menu-mesa/page.tsx
- usa: getFiestaParaPantalla en src/app/(app)/fiestas/nueva/invitados/page.tsx
- usa: getFiestaParaPantalla en src/app/(app)/fiestas/nueva/muro-social/page.tsx
- usa: getFiestaParaPantalla en src/app/(app)/fiestas/nueva/en-vivo/page.tsx
- usa: getFiestaParaPantalla en src/app/(app)/fiestas/nueva/modulo-invitado/page.tsx
- usa: getFiestaParaPantalla en src/app/(app)/fiestas/nueva/pantallas-totem/page.tsx
- usa: getFiestaParaPantalla en src/app/(app)/fiestas/nueva/gestion-documental/page.tsx

### 231-gemini-contraste-selector-simulador.md
- archivo: src/app/simulador/page.tsx
- usa: SimulatorHubPage en src/app/simulador/page.tsx

### 232-gemini-devolucion-1353-septima-vuelta.md
- bloque sin comprobación -> Bloque 3 — catorce pruebas de navegador en rojo (escritorio y celular)

### 234-gemini-la-ia-arma-la-web-del-evento.md
- usa: armarWebConIA en src/app/(app)/fiestas/nueva/pagina-web/page.tsx
- usa: Deshacer en src/app/(app)/fiestas/nueva/pagina-web/page.tsx
- archivo: src/app/portal-cliente/[id]/tu-web/page.tsx
- usa: elegirPropuestaDeWeb en src/app/portal-cliente/[id]/tu-web/page.tsx

### 235-gemini-la-ia-hace-sola-lo-que-hoy-es-a-mano.md
- usa: briefDj en src/app/(app)/fiestas/nueva/musica/page.tsx
- usa: generateTestimonialAction en src/app/(app)/settings/feedback/page.tsx
- usa: analyzeEventPlan en src/app/(app)/fiestas/nueva/reuniones/page.tsx
- usa: estacionamiento en src/app/(app)/fiestas/nueva/logistica/page.tsx
- usa: menu en src/app/(app)/fiestas/nueva/alergias/page.tsx
- usa: suggestPalette en src/app/(app)/fiestas/nueva/decoracion/page.tsx
- no-usa: consola en src/app/(app)/fiestas/nueva/invitados/layout/page.tsx

### 236-gemini-centro-de-control-y-la-app-que-aprende.md
- archivo: src/app/(app)/centro-de-control/page.tsx
- usa: darOrdenPorVozOTexto en src/app/(app)/centro-de-control/page.tsx
- usa: Para tu OK en src/app/(app)/centro-de-control/page.tsx
- usa: Tus reglas en src/app/(app)/centro-de-control/page.tsx
- usa: Lo que hizo sola en src/app/(app)/centro-de-control/page.tsx

### 237-gemini-devolucion-1365.md
- usa: hayPresupuestoParaIA en src/lib/commercial/commercial-followup.ts
- usa: elegirPropuestaDeWeb en src/app/portal-cliente/[id]/tu-web/page.tsx
- archivo: src/app/(app)/centro-de-control/page.tsx
- usa: darOrdenPorVozOTexto en src/app/(app)/centro-de-control/page.tsx
- usa: await navigator.clipboard.writeText en src/app/(app)/fiestas/nueva/logistica/page.tsx

### 239-gemini-datos-dialogo-propuestas.md
- usa: crearTresPropuestasDeWeb en src/app/(app)/fiestas/nueva/pagina-web/page.tsx

### 242-gemini-con-o-sin-alcohol-en-la-barra.md
- usa: mayores de 18 en src/app/(app)/fiestas/nueva/carteleria/page.tsx

### 243-gemini-textos-que-venden-en-el-simulador.md
- usa: Tu fiesta, como la imaginás en src/app/simulador-de-presupuesto/page.tsx
- usa: ¿Por qué elegir AK Producciones? en src/app/simulador-de-presupuesto/page.tsx
- usa: Coordinar mi entrevista gratuita en src/app/simulador-de-presupuesto/page.tsx

### 244-gemini-el-blog-no-dice-que-publico-sin-publicar.md
- usa: Última nota publicada en src/app/(app)/settings/contenido-publico/page.tsx
- usa: No se pudo armar el testimonio en src/app/(app)/settings/feedback/page.tsx

### 245-gemini-la-portada-vende-con-confianza.md
- usa: /public/corporativos en src/lib/seo/paginas-publicas.ts
- bloque sin comprobación -> Bloque 3 — testimonios antes y entrevista a la vista

### 246-gemini-la-seccion-de-la-app-se-entiende.md
- bloque sin comprobación -> Bloque 2 — la barra muestra la carta real

### 247-gemini-admin-sesiones-y-plata.md
- usa: puede en src/app/(app)/admin/page.tsx
- no-usa: en tiempo real en src/app/(app)/admin/page.tsx
- usa: actualizarFiesta en src/app/admin/ventas/page.tsx
- usa: idIntento en src/app/admin/carga-historicos/page.tsx
- usa: Por cobrar en src/app/admin/finanzas/page.tsx
- bloque sin comprobación -> Bloque 4 — usuarios: el último dueño y las casillas que no hacen nada

### 249-gemini-contabilidad-centavos-y-borrado-atomico.md
- bloque sin comprobación -> Bloque 4 — la misma forma, sin plata (borrar algo que otro está usando)

### 250-gemini-asi-va-a-quedar-tu-fiesta.md
- usa: Así va a quedar tu fiesta en src/app/(app)/fiestas/nueva/decoracion/page.tsx

### 251-gemini-un-solo-numero-de-plata.md
- usa: pagosCliente en src/app/admin/finanzas/page.tsx

### 252-devolucion-pr1370-sesiones-y-plata.md
- usa: actualizarFiesta en src/app/admin/ventas/page.tsx

### 253-devolucion-pr1371-foto-salon.md
- usa: generarVisualizacionSalonAi en src/app/(app)/fiestas/nueva/decoracion/page.tsx
- usa: Salon3DClienteView en src/app/portal/[fiestaId]/decoracion/page.tsx

### 256-codex-devolucion-1375-asistente.md
- bloque sin comprobación -> Bloque 3 — el agente "Previsor" se puede correr a mano

### 262-gemini-el-prospecto-del-anuncio-va-al-simulador-y-a-la-entrevista.md
- bloque sin comprobación -> Bloque 3 — los mensajes que preparan los agentes no pisan la bandeja
- bloque sin comprobación -> Bloque 4 — el Centro de control usa el mismo resumen del negocio

### 263-gemini-la-app-instalada-pregunta-quien-sos.md
- usa: /entrar en src/app/manifest.ts
- bloque sin comprobación -> Bloque 3 — el invitado entra sin el enlace

### 265-gemini-entretenimientos-al-nivel-del-rubro-y-control-de-pantalla-desde-el-celular.md
- usa: control-pantalla en src/app/(app)/fiestas/nueva/muro-social/page.tsx
- bloque sin comprobación -> Bloque 4 — lo que el rubro tiene y acá falta

### 270-gemini-vuelta-de-tuerca-barra-ventas-y-recuerdo.md
- usa: meses en src/app/(app)/empresa/menus/tragos/page.tsx

### 271-gemini-ak-editor-inteligente.md
- archivo: src/app/(app)/edicion-videos/page.tsx
- usa: /edicion-videos en src/components/main-nav.tsx

### 276-gemini-acceso-de-auditor-externo.md
- usa: exigirQueSePuedaGuardar en src/lib/whatsapp/meta-sender.ts

### 277-gemini-la-web-no-pierde-lo-que-eligio-el-prospecto.md
- usa: paquete= en src/app/catalogo/[tipo]/page.tsx
- prueba: tests/e2e/el-catalogo-lleva-lo-elegido-al-simulador.spec.ts
- usa: SENIA en src/app/catalogo/[tipo]/page.tsx
- no-usa: Se requiere el 30 % del total en src/app/catalogo/[tipo]/page.tsx

### 278-gemini-claves-de-las-tareas-y-comparacion-segura.md
- usa: CRON_SECRET en apphosting.yaml
- usa: secrets: ['CRON_SECRET'] en functions/src/index.ts
- prueba: src/__tests__/el-despertador-lleva-la-clave.test.ts

### 279-gemini-devolucion-1385-el-auditor-no-toca-nada.md
- usa: exigirQueSePuedaGuardar en src/lib/google-workspace.ts
- bloque sin comprobación -> Bloque 1 — Cerrar el acceso tiene que cerrarlo de verdad

### 280-gemini-fotos-editadas-solas-con-el-estilo-ak.md
- archivo: src/app/(app)/settings/estilo-fotos/page.tsx

### 282-gemini-la-presencia-digital-trabaja-sola.md
- bloque sin comprobación -> Bloque 4 — Publicar solo

### 283-gemini-la-app-simple-y-de-celular.md
- archivo: src/app/(app)/mas/page.tsx
- usa: /mi-dia en src/lib/auth/redirect.ts
- archivo: src/components/fiesta/barra-de-la-fiesta.tsx
- usa: BarraDeLaFiesta en src/app/(app)/fiestas/[id]/centro/page.tsx
- usa: BarraDeLaFiesta en src/app/(app)/fiestas/nueva/page.tsx
- prueba: src/__tests__/un-solo-inicio.test.ts
- prueba: tests/e2e/la-fiesta-tiene-una-sola-barra.spec.ts

### 284-gemini-la-app-reorganizada-por-completo.md
- bloque sin comprobación -> Bloque 3 — "La Empresa" pasa a ser "Recursos"

### 285-gemini-lo-que-encontro-el-auditor.md
- no-usa: configuración: { nombreEvento en src/app/(app)/fiestas/nueva/pagina-web/page.tsx
- usa: grid-cols-2 sm:grid-cols-4 en src/app/(app)/fiestas/nueva/en-vivo/page.tsx
- usa: grid-cols-2 sm:grid-cols-3 en src/app/(app)/centro-de-control/page.tsx
- bloque sin comprobación -> Bloque 7 — El portal dice "¡Llegó el gran día!" un mes después de la fiesta (P2)
- bloque sin comprobación -> Bloque 10 — El error de la invitación casi no se lee (P2)

### 286-gemini-informe-final-del-auditor.md
- usa: getBackupStatus en src/app/(app)/settings/backup-final/page.tsx
- usa: formatearFechaEvento en src/app/(app)/fiestas/nueva/decoracion/pdf/page.tsx
- usa: formatearFechaEvento en src/app/(app)/fiestas/nueva/configuracion/page.tsx
- no-usa: href="/fiestas/nueva/decoracion"> en src/app/(app)/fiestas/nueva/decoracion/pdf/page.tsx
- usa: ImagenConRespaldo en src/app/portal/[fiestaId]/moodboard/page.tsx

### 287-gemini-devolucion-282-283.md
- usa: setAjustesPublicarSolo en src/app/(app)/settings/page.tsx
- bloque sin comprobación -> Bloque 2 — Una foto sin permiso de promoción no se publica sola (P1)

### 288-gemini-informe-integral-del-auditor.md
- no-usa: Salón propio en src/app/marketing/page.tsx
- usa: SITE_URL en src/app/marketing/page.tsx
- no-usa: [NOMBRE] en src/app/marketing/page.tsx
- no-usa: [X] años en src/app/marketing/page.tsx
- usa: dedupeImportedEventCopies en src/app/(app)/empresa/dashboard/page.tsx
- usa: ultimoFallo en src/app/(app)/settings/tareas-automaticas/page.tsx
- usa: ELIMINAR en src/app/(app)/settings/datos/page.tsx
- bloque sin comprobación -> Bloque 3 — Las 26 miniaturas de la galería del equipo no cargan (P2)
- bloque sin comprobación -> Bloque 4 — AK Editor: Wfolio decía "subido" sin subir, y el programa que se baja está viejo (P1)
- bloque sin comprobación -> Bloque 5 — Tareas automáticas: la pantalla no dice por qué una tarea falla (P2)

### 289-gemini-la-ia-en-dos-niveles.md
- usa: gemini-pro-latest en src/ai/genkit.ts

### 290-gemini-informe-parte-3-del-auditor.md
- usa: simulator-first-step-cta en tests/e2e/el-simulador-respeta-el-tipo-de-fiesta.spec.ts
- no-usa: wfolio y Google Drive en src/app/post-fiesta/[fiestaId]/page.tsx

### 291-gemini-informe-del-auditor-ia-y-cobertura.md
- bloque sin comprobación -> Bloque 4 — El blog no dice "corrió" sin nota nueva (P2)
- bloque sin comprobación -> Bloque 5 — El Encargado General: el error de los 40 segundos (P2)

### 292-gemini-prueba-funcional-del-auditor.md
- bloque sin comprobación -> Bloque 3 — El tablero del CRM cuenta igual que los indicadores (P2, plata a la vista)
- bloque sin comprobación -> Bloque 4 — Reiniciar presupuestos no deja al prospecto apuntando a la nada (P2)
- bloque sin comprobación -> Bloque 6 — El buzón sólo acepta imágenes que son imágenes (P2)
- bloque sin comprobación -> Bloque 7 — El kiosco encuentra la fiesta de hoy sin sesión (P2)

### 293-gemini-ida-y-vuelta-contra-la-base.md
- bloque sin comprobación -> Bloque 3 — Lo que quede, por orden

### 297-gemini-textos-de-la-web-que-no-se-sostienen.md
- no-usa: Instantaneo en src/app/simulador/page.tsx

### 298-gemini-la-edicion-sola-de-punta-a-punta.md
- bloque sin comprobación -> Bloque 9 — URGENTE: la ficha de la fiesta se rompió en tu entrega 1393

### 299-gemini-el-auditor-prueba-cada-papel.md
- prueba: src/__tests__/el-auditor-prueba-cada-papel.test.ts
- prueba: tests/e2e/el-auditor-prueba-cada-papel.spec.ts

### 300-gemini-textos-de-la-app-por-dentro.md
- no-usa: PR #445 en src/app/(app)/contabilidad/comercial-360/page.tsx
- prueba: src/__tests__/los-nombres-rotos-se-reparan.test.ts
- prueba: src/__tests__/el-cliente-no-ve-lenguaje-interno.test.ts
- prueba: src/__tests__/el-contrato-no-muestra-marcadores.test.ts

### 301-gemini-la-contabilidad-cuenta-lo-que-dice.md
- prueba: src/__tests__/el-crm-avanza-con-la-venta.test.ts
- prueba: src/__tests__/el-presupuesto-muestra-el-ajuste.test.ts
- prueba: src/__tests__/el-contrato-no-tiene-huecos.test.ts
- bloque sin comprobación -> Bloque 3 — El CRM avanza con la venta real (P2)

### 302-gemini-entretenimiento-y-pantallas-de-la-noche.md
- archivo: src/app/evento/totem/[fiestaId]/page.tsx
- prueba: src/__tests__/las-pantallas-de-la-noche-piden-permiso.test.ts

### 303-gemini-catalogo-fiestas-pasadas-y-portal.md
- no-usa: Cliente ${idx + 1} en src/app/catalogo/[tipo]/page.tsx
- bloque sin comprobación -> Bloque 4 — El catálogo (P2, lo ve el prospecto)

### 308-gemini-lo-que-encontro-la-reauditoria.md
- usa: esSesionDeSoloLectura en src/app/(app)/eventos/page.tsx
- no-usa: Stonk en src/app/(app)/empresa/menus/tragos/page.tsx

### 310-gemini-lo-que-encontro-el-retest-integral.md
- bloque sin comprobación -> Bloque 1 — URGENTE, sólo lectura, en la computadora del dueño: ¿dónde están las fiestas?

### 311-gemini-nuevo-escaneo-del-auditor.md
- usa: /settings/budget-display en src/app/(app)/settings/page.tsx
- bloque sin comprobación -> Bloque 2 — El presupuesto manual avanza con -1 adultos (N-02)
- bloque sin comprobación -> Bloque 4 — Las guías se pueden revisar enteras antes de aplicar (N-04, A-01)

### 314-gemini-el-simulador-vende-primero-el-valor.md
- bloque sin comprobación -> Bloque 6 — Medir cuánto vende

### 315-gemini-auditoria-funcional-de-botones.md
- bloque sin comprobación -> Bloque 2 — El buzón de recuerdos no confirma (Hallazgo 3)
- bloque sin comprobación -> Bloque 3 — Confirmar asistencia (RSVP) sin respuesta (Hallazgo 1)

### 316-gemini-auditoria-de-aceptacion.md
- bloque sin comprobación -> Bloque 1b — Personas enteras (nueva ronda, 10:16) — YA ARREGLADO POR CLAUDE

### 317-gemini-revision-transversal-alertas-y-tableros.md
- usa: getDashboardKpiData en src/app/(app)/alertas/page.tsx
- usa: últimos 12 meses en src/app/analytics/page.tsx

### 318-gemini-pruebas-funcionales-del-auditor.md
- bloque sin comprobación -> Bloque 5 — Observaciones que sí se arreglan

### 319-gemini-auditoria-integral.md
- usa: Generar balance de cierre en src/app/(app)/multiagente/acciones/page.tsx

### 320-gemini-auditoria-18-noviembre.md
- usa: ordenarPorHoraDelEvento en src/app/(app)/fiestas/nueva/itinerario/page.tsx
- usa: ordenarPorHoraDelEvento en src/app/(app)/fiestas/nueva/orden-de-evento/page.tsx
- usa: sorteoCandidatos en src/app/(app)/fiestas/nueva/muro-social/page.tsx
- no-usa: las 4 tareas en src/app/(app)/settings/tareas-automaticas/page.tsx
- usa: suspendid en src/app/recursos-multi-evento/page.tsx
- bloque sin comprobación -> Bloque 4 — Cantidades escritas a mano que no coinciden con la lista

### 321-gemini-reorganizar-y-achicar-la-app.md
- usa: menuAsignadoId en src/app/evento/hub/[fiestaId]/page.tsx
- bloque sin comprobación -> Bloque 5 — La fiesta: de 83 a unas 35, en las 5 pestañas que ya existen

### 324-gemini-decisiones-rapidas-con-ia.md
- usa: reservarConsumoIA en src/lib/ai/decisiones.ts

### 325-gemini-todos-los-mensajes-al-crm.md
- usa: reservarConsumoIA en src/lib/ai/decisiones.ts

### 330-gemini-cada-invitado-encuentra-sus-fotos-solo.md
- archivo: src/app/(app)/fiestas/nueva/muro-social/page.tsx

### 333-gemini-auditoria-externa-21-noviembre.md
- usa: Sin datos de publicaciones en src/app/(app)/empresa/presencia-digital/presencia-digital-client.tsx

### 347-gemini-las-paginas-por-tipo-de-fiesta.md
- usa: Imagen ilustrativa en src/app/bodas/page.tsx

### 378-gemini-la-web-y-el-blog-del-27-11.md
- no-usa: canonical: '/public/blog', en src/app/public/blog/page.tsx
- usa: akproduccionessalto.wordpress.com en src/app/public/blog/page.tsx

### 40-lo-que-hace-la-ia-en-el-rubro.md
- usa: elegir-las-mejores en src/lib/album/armar-album.ts

### 41-terminar-lo-que-marca-el-panel.md
- usa: getGuestAdultsCount en src/app/(app)/fiestas/nueva/decoracion/page.tsx

### 43-lo-que-le-falta-al-cliente-y-al-invitado.md
- usa: addInvitado en src/app/(app)/fiestas/nueva/invitados/page.tsx
- usa: subirIdeasDecoracionCliente en src/app/portal/[fiestaId]/decoracion/page.tsx
- usa: fotosIdeasCliente en src/app/(app)/fiestas/nueva/decoracion/page.tsx

### 44-la-pantalla-en-blanco-al-redirigir.md
- usa: next/dynamic en src/app/(app)/fiestas/nueva/decoracion/page.tsx

### 45-evaluacion-pendientes.md
- usa: getSocialPosts en src/app/(app)/empresa/redes-sociales/page.tsx
- usa: getEntertainmentGuestPath en src/app/(app)/fiestas/nueva/entretenimiento/page.tsx

### 47-marketing-redes.md
- usa: SocialPostCard en src/app/(app)/empresa/redes-sociales/page.tsx
- usa: TopeDeGastoControl en src/app/(app)/contabilidad/crm/marketing-ads/page.tsx

### 49-contabilidad-sin-falsos-exitos.md
- usa: updateCuotaEstado en src/app/(app)/fiestas/nueva/plan-pagos/page.tsx

### 52-el-3d-muestra-lo-que-se-acordo.md
- usa: pixelsPerMeter en src/app/(app)/fiestas/nueva/invitados/layout/page.tsx

### 54-el-portal-del-cliente-guarda-y-no-filtra.md
- usa: visibleParaCliente en src/app/(app)/fiestas/nueva/itinerario/page.tsx

### 55-la-decoracion-entrega-lo-que-promete.md
- usa: generarVisualizacionSalonAi en src/app/(app)/fiestas/nueva/decoracion/page.tsx
- usa: fotosGeneradasAi en src/app/(app)/fiestas/nueva/decoracion/page.tsx
- usa: notaDecoracionParaElCliente en src/app/(app)/fiestas/nueva/decoracion/page.tsx

### 56-los-ajustes-de-avisos-se-guardan-de-verdad.md
- usa: leerPreferenciasDeAvisos en src/app/(app)/settings/notifications/page.tsx

### 59-el-cartel-no-dice-protegido-sin-saberlo.md
- archivo: src/app/(app)/settings/backup/page.tsx
- usa: comoEstaElRespaldo en src/app/(app)/settings/backup/page.tsx

### 65-la-carga-operativa-avisa-cuando-no-alcanza.md
- archivo: src/app/(app)/fiestas/nueva/carga-operativa/page.tsx
- usa: checkAssetConflicts en src/app/(app)/fiestas/nueva/carga-operativa/page.tsx

### 66-la-carga-operativa-se-sincroniza-entre-operadores.md
- archivo: src/app/(app)/fiestas/nueva/carga-operativa/page.tsx
- usa: actualizadoAt en src/app/(app)/fiestas/nueva/carga-operativa/page.tsx
- usa: mergeRemoteOperationalState en src/app/(app)/fiestas/nueva/carga-operativa/page.tsx

### 68-la-hoja-del-dj-dice-la-verdad.md
- archivo: src/app/(app)/fiestas/nueva/musica/pdf/page.tsx
- usa: clipboard en src/app/(app)/fiestas/nueva/musica/pdf/page.tsx
- usa: formatearFechaEvento en src/app/(app)/fiestas/nueva/musica/pdf/page.tsx

### 69-el-video-de-vida-no-promete-lo-que-no-cumple.md
- usa: X-Fotos-Fallidas en src/app/(app)/fiestas/nueva/video-vida/page.tsx

### 70-la-lista-de-regalos-respeta-lo-que-decide-el-cliente.md
- archivo: src/app/(app)/fiestas/nueva/regalos/page.tsx
- usa: Cargar sugerencias en src/app/(app)/fiestas/nueva/regalos/page.tsx

### 71-las-guias-de-armado-no-duplican-tareas.md
- usa: comprasSugeridas en src/app/(app)/fiestas/nueva/catering/page.tsx

### 72-tres-barridos-de-lo-que-encontro-codex.md
- archivo: src/app/(app)/fiestas/nueva/regalos/page.tsx
- usa: setIsLoading(false) en src/app/(app)/fiestas/nueva/regalos/page.tsx
- usa: consolidarCompras( en src/app/(app)/fiestas/nueva/resumen-planificacion/page.tsx

### 73-lo-que-encontro-codex-en-impresos-itinerario-y-reuniones.md
- archivo: src/app/(app)/fiestas/nueva/carteleria/page.tsx
- usa: formatearFechaEvento en src/app/(app)/fiestas/nueva/carteleria/page.tsx
- archivo: src/app/(app)/fiestas/nueva/numeros-mesa/page.tsx
- archivo: src/app/(app)/fiestas/nueva/fotografia/page.tsx
- usa: updateFotografiaYFilmacionFiestaActual en src/app/(app)/fiestas/nueva/fotografia/page.tsx
- usa: updateProgramaFiestaActual en src/app/(app)/fiestas/nueva/itinerario/page.tsx

### 75-el-cliente-ve-su-salon-en-3d.md
- archivo: src/app/(app)/fiestas/nueva/invitados/layout/page.tsx
- usa: generarEscenaAutomatica( en src/app/(app)/fiestas/nueva/invitados/layout/page.tsx
- usa: barra en src/app/(app)/fiestas/nueva/invitados/layout/page.tsx

### 85-una-respuesta-vieja-no-desmarca-lo-cargado.md
- usa: mezclar-carga en src/app/(app)/fiestas/nueva/carga-operativa/page.tsx

### 86-lo-que-pidio-el-duenio-el-25-de-septiembre.md
- usa: firmaDigitalConstancia en src/app/(app)/fiestas/nueva/gestion-documental/contrato-servicio/page.tsx
- usa: obtenerPropuestaEquipoAction en src/app/(app)/fiestas/nueva/personal/page.tsx

### 87-la-descarga-del-video-de-vida-avisa-lo-que-falta.md
- usa: X-Fotos-Fallidas en src/app/(app)/fiestas/nueva/video-vida/page.tsx

### 92-cierre-de-publicacion-con-evidencia.md
- archivo: docs/evidencias/ensayo-en-el-salon-resultado.md

### 94-totem-muro-y-estaciones-a-la-par-del-rubro.md
- usa: cuadrosDelLoop en src/app/(app)/fiestas/nueva/entretenimiento/page.tsx
- usa: vueltas360 en src/app/(app)/fiestas/nueva/entretenimiento/page.tsx
- usa: tamanoPapel en src/app/(app)/fiestas/nueva/entretenimiento/page.tsx
- usa: recorteSinTela en src/app/(app)/fiestas/nueva/entretenimiento/page.tsx
- usa: fondoMuro en src/app/(app)/fiestas/nueva/muro-social/page.tsx
- usa: /evento/impresion/ en src/app/(app)/fiestas/nueva/pantallas-totem/page.tsx
- usa: copiarConfiguracion en src/app/(app)/fiestas/nueva/entretenimiento/page.tsx

### 95-a-la-par-del-rubro-en-toda-la-app.md
- usa: saveScheduledMessage en src/app/(app)/alertas/page.tsx
- archivo: src/app/(app)/fiestas/nueva/reunion-organizacion/page.tsx
- archivo: src/app/(app)/fiestas/nueva/orden-de-evento/page.tsx
- usa: ak-equipo: en src/app/(app)/fiestas/nueva/carga-operativa/page.tsx
- usa: tipoEvento en src/app/(app)/fiestas/nueva/itinerario/page.tsx

### 96-ningun-boton-lleva-a-algo-oculto.md
- no-usa: +500 en src/app/catalogo/[tipo]/page.tsx

### 98-promocion-configurable-y-videos-de-ayuda.md
- archivo: src/app/(app)/settings/videos-de-ayuda/page.tsx

### 99-devolucion-de-la-entrega-96-97-98.md
- usa: Array.isArray(itinerario) en src/app/(app)/fiestas/nueva/itinerario/page.tsx

### DEVOLUCION-42-la-vista-3d-no-se-abre.md
- archivo: src/app/(app)/fiestas/nueva/decoracion/page.tsx
- usa: is3DMode en src/app/(app)/fiestas/nueva/decoracion/page.tsx

### ../QUE-HAY-EN-LA-APP.md
- usa: armarHojaDeCocina en src/app/(app)/fiestas/nueva/catering/hoja-de-cocina/page.tsx

### ../YA-RESUELTO.md
- no-usa: canonical: '/public/blog', en src/app/public/blog/page.tsx
- usa: akproduccionessalto.wordpress.com/feed en src/lib/blog/ultimas-notas.ts
- - El muro rechazaba en el celular las fotos que medía movidas u oscuras ("Esta foto no está permitida"): nadie lo había
- pedido y en una fiesta con poca luz rebota fotos buenas. Se sacó; la IA sólo ordena el álbum por calidad.
- - El estilo de fotos y "Armar con IA" andaban: Gemini cambió los títulos de las tarjetas y el armador pasó a tres pasos, y las
- pruebas siguen a la pantalla nueva. La de la presentación pasó al repetirla.
- - **Descartado:** cambiar `/catalogo` por `/presentacion-led` en la lista para Google. La presentación no es una página
- pública de venta (rompía cinco controles) y Google sigue solo el desvío.
- - **Qué pasó:** compila y Jest da verde, pero cuatro pantallas no hacen lo que dicen (subir al muro sin cartel, estilo de
- fotos, "Armar con IA" y la presentación sin el botón de presupuesto). Los arreglos de Claude quedaron en `claude/juntar-1451`.
- usa: consumoValido en src/app/(app)/empresa/menus/tragos/page.tsx
- usa: PAGO_MINIMO_TRIMESTRAL_DEL_CONTRATO en src/app/(app)/fiestas/nueva/gestion-documental/contrato-servicio/page.tsx
- usa: reemplazosDeFechasDelContrato en src/app/(app)/fiestas/nueva/gestion-documental/recibo-pago/page.tsx
- usa: cobrosDelRecibo en src/app/(app)/fiestas/nueva/gestion-documental/recibo-pago/page.tsx
- usa: esAdministrador en src/app/api/admin/clean-db/route.ts
- usa: anioDeLaFechaDelEvento(eventoFecha) en src/app/simulador-de-presupuesto/page.tsx
- archivo: src/app/(app)/fiestas/nueva/carga-operativa/pdf/page.tsx
- archivo: src/app/(app)/customers/reporte/page.tsx
- usa: handleShare en src/app/(app)/customers/reporte/page.tsx
- archivo: src/app/(app)/fiestas/nueva/gestion-costos-rentabilidad/reporte/page.tsx
- usa: handleShare en src/app/(app)/fiestas/nueva/gestion-costos-rentabilidad/reporte/page.tsx
- archivo: src/app/portal-cliente/[id]/fotos-video/page.tsx
- usa: getSocialPosts en src/app/portal-cliente/[id]/fotos-video/page.tsx
- archivo: src/app/(app)/fiestas/nueva/gestion-costos-rentabilidad/reporte/page.tsx
- usa: getProfitAndLossData en src/app/(app)/fiestas/nueva/gestion-costos-rentabilidad/reporte/page.tsx
- usa: updateShoppingListStatus en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx
- usa: runSmartAutomations en src/app/control-tower/automatizaciones/page.tsx
- usa: uploadPhysicalContract en src/app/(app)/fiestas/nueva/gestion-documental/contrato-servicio/page.tsx
- usa: updateShoppingListStatus en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx
- usa: runSmartAutomations en src/app/control-tower/automatizaciones/page.tsx
- usa: saveInvitationTemplate en src/app/(app)/settings/templates/invitaciones/page.tsx
- usa: PwaInstallButton en src/app/(app)/settings/instalar-app/page.tsx
- usa: parseUruguayDate en src/app/(app)/contabilidad/crm/agenda/page.tsx
- usa: estadoDeCuenta.pagado en src/app/(app)/fiestas/nueva/gestion-documental/recibo-pago/page.tsx
- usa: calcularEstadoDeCuenta en src/app/(app)/fiestas/nueva/en-vivo/page.tsx
- usa: calcularGananciaDeEvento en src/app/admin/finanzas/page.tsx
- usa: fiestasNoSeLeyeron en src/app/control-tower/page.tsx
- usa: loadError en src/app/control-tower/comercial/page.tsx
- usa: loadError en src/app/control-tower/post-fiesta/page.tsx
- usa: setError en src/app/control-tower/automatizaciones/page.tsx
- usa: getFiestaById en src/app/(app)/fiestas/nueva/centro/page.tsx
- usa: estadoHistorialInstagram en src/app/(app)/settings/sincronizaciones/page.tsx
- usa: sinLectura en src/app/(app)/empresa/redes-sociales/page.tsx
- usa: employeesNeedingAttention en src/app/(app)/settings/google-workspace/page.tsx
- usa: vozEnVivoMinutosPorDia en src/app/(app)/settings/asistente/page.tsx
- usa: ejecutarPromptConFallback en src/ai/flows/extract-contract-data.ts
- usa: generateWithGeminiFallback en src/lib/social-media/clasificador-comentarios.ts
- usa: generateWithGeminiFallback en src/lib/social-media/comments-backfill.ts
- usa: scannedToken en src/app/(app)/fiestas/nueva/invitados/checkin-scanner/page.tsx
- usa: calculateSalaryBreakdown en src/app/(app)/fiestas/nueva/personal/recibos/page.tsx
- usa: formatearFechaEvento en src/app/(app)/fiestas/nueva/personal/recibos/page.tsx
- usa: consolidarCompras en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx
- usa: consolidarCompras en src/app/(app)/fiestas/nueva/resumen-planificacion/page.tsx
- usa: href="/admin" en src/components/main-nav.tsx
- usa: reproducirVozReal en src/app/(app)/empresa/configurador-reunion/page.tsx
- usa: hayFallasAnotadas en scripts/se-puede-publicar.mjs
- archivo: src/app/(app)/settings/backup/page.tsx
- usa: armarHojaDeCocina en src/app/(app)/fiestas/nueva/catering/hoja-de-cocina/page.tsx
- archivo: src/app/(app)/admin/page.tsx
- usa: dailyBudgetUYU en src/app/(app)/contabilidad/crm/marketing-ads/page.tsx
- usa: comoSalioLaRestauracion en src/app/(app)/settings/backup/page.tsx
- usa: claveDeConsolidado en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx
- usa: armarPedidoAlProveedor en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx
- usa: RecepcionDelPedido en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx
- usa: CierreDeBarra en src/app/(app)/fiestas/nueva/barra-tecnologica/page.tsx
- usa: textos-avisos-al-cliente en src/app/(app)/alertas/page.tsx
- no-usa: whatsapp/avisos-al-cliente' en src/app/(app)/alertas/page.tsx
- archivo: src/__tests__/las-recetas-de-la-barra-son-las-del-duenio.test.ts
- prueba: src/__tests__/salon-cliente-foto-real-y-errores.test.ts
- usa: fiestaData.menuAsignadoId en src/app/(app)/fiestas/nueva/catering/lista-compras/page.tsx

### ../LO-QUE-NO-VI.md
- no-usa: .slice(0, 6) en src/app/(app)/fiestas/nueva/orden-de-evento/page.tsx
- no-usa: void persistItemPatch en src/app/(app)/fiestas/nueva/carga-operativa/page.tsx
- Ajustes editables
- Copiar de otra fiesta
- Catalogo de elementos
- Tablero de inspiracion del cliente
- Paleta de colores
- Lienzo para armar el diseno
- Lista de lo que hay que montar
- Muestrario de fiestas anteriores
- Plano para poner las mesas
- Que cuente los invitados solo
- Que avise si un elemento ya esta usado
- Vista 3D que se dibuje
- Se arma solo con los mejores

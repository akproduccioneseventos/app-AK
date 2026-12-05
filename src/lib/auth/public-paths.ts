export const PUBLIC_PATH_PREFIXES = [
  '/login',
  // La puerta de la app instalada (orden 263): sólo muestra los botones de "¿Quién sos?"; cada
  // botón lleva a su propia entrada, que pide su clave o su sesión.
  '/entrar',
  '/landing',
  '/evento/actual',
  '/evento/social',
  '/evento/barra',
  '/evento/totem',
  // Tótem de bienvenida (orden 121): lo usa el invitado con su QR, sin sesión. Sólo muestra
  // lo que devuelve obtenerVideoBienvenidaTotem con el token del invitado.
  '/evento/bienvenida',
  '/evento/muro-en-vivo',
  '/evento/logistica',
  '/evento/video-vida',
  '/evento/zona-digital',
  '/invitacion',
  '/portal-invitado',
  '/i',
  '/video-vida',
  '/feedback',
  '/portal',
  '/simulador-de-presupuesto',
  '/acceso-personal',
  '/public',
  '/blog',
  '/portal-cliente',
  '/post-fiesta',
  '/buscar',
  '/simulador',
  '/simulador-ak',
  '/proveedor',
  // Catalogo digital por tipo de fiesta: es material de venta pensado para
  // compartirle el enlace a un prospecto. Vive fuera del grupo (app), no
  // consulta la sesion y solo carga textos publicos y el WhatsApp de contacto,
  // pero faltaba declararlo aca, asi que el visitante chocaba con el login.
  '/catalogo',
  '/privacidad',
  '/presentacion',
  '/presentacion-led',
  // La presentacion LED, que es publica, manda al visitante aca desde tres de
  // sus laminas (`/galeria-led?categoria=Regalo exclusivo`, `Entrada`,
  // `Catering`) para que vea fotos. Sin declararla, el prospecto tocaba "ver
  // fotos" y caia en la pantalla de ingreso.
  '/galeria-led',
  // Las cuatro paginas de venta del negocio. `src/lib/seo/paginas-publicas.ts`
  // se las ofrece a Google y les arma titulo y descripcion, pero faltaba
  // declararlas aca: el prospecto que llegaba desde Google o desde un enlace de
  // WhatsApp chocaba con la pantalla de ingreso, y Google tampoco podia leerlas.
  // Es la tercera vez que pasa lo mismo (ya habia pasado con `/catalogo` y con
  // `/galeria-led`), por eso ahora hay una prueba que mantiene las dos listas
  // atadas: `src/__tests__/paginas-de-venta-abiertas.test.ts`.
  '/bodas',
  '/quinceaneras',
  '/cumpleanos',
  '/fiestas-empresariales',
  '/fiestas-infantiles',
  '/15-anos',
  '/experiencia-ak',
  '/experiencia',
  '/tecnologia',
  '/evento/ar',
  '/enlaces',
  // El QR inteligente que se pega en la fiesta. La pantalla dice "Elegi como
  // queres entrar" y el primer boton es "Entrar como invitado": la escanea el
  // invitado con su celular, sin cuenta. Estaba tapada, asi que el que escaneaba
  // caia en la pantalla de ingreso en plena fiesta.
  '/q',
  // La demostracion de tecnologia que se le muestra al prospecto: la enlaza la
  // presentacion LED, que es publica, desde su propia lamina. El prospecto la
  // tocaba delante del vendedor y caia en el login. El resto de `/marketing` es
  // del equipo y queda pidiendo cuenta.
  '/marketing/demo-tecnologia',
  '/evento/mi-mesa',
  '/evento/en-vivo',
  '/evento/galeria',
  // EL ALBUM DEL RECUERDO ES EL REGALO FINAL DEL CLIENTE, y hasta el 2 de
  // septiembre de 2026 **pedia iniciar sesion**: el invitado que recibia el
  // enlace caia en el login y no lo podia abrir. Era la unica pantalla del
  // evento que no era publica -la galeria, el muro y las seis estaciones si lo
  // son-, y fue un olvido, no una decision.
  //
  // Se abre sin riesgo: lee **las mismas fuentes publicas que la galeria**
  // (`getPublicSocialEvent` y `getPublicSocialPosts`), asi que no muestra nada
  // que no se viera ya con el enlace de la galeria. Y va por fiesta: quien
  // tiene el enlace de una fiesta ve esa, no las demas.
  '/evento/album',
  '/evento/dj',
  '/evento/hub',
  '/evento/fotocabina',
  '/evento/plataforma-360',
  '/evento/touchpix',
  '/evento/espejo-magico',
  '/evento/bogue',
  '/evento/buzon',
  '/invitado',
  '/club-uruguay',
  '/pago',
  '/api/cron',
  // Nuevos prefijos solicitados (Orden 379/380)
  '/fotocabina-salto',
  '/plataforma-360-salto',
  '/dj-e-iluminacion-salto',
  '/barra-de-tragos-salto',
  '/catering-salto',
  '/decoracion-salto',
  '/salon-de-fiestas-salto',
] as const;

export const PUBLIC_EXACT_PATHS = new Set([
  '/api/cron-despachador',
  '/api/despertar',
  '/api/meta/webhook',
  '/',
  '/fiestas',
  '/api/health',
  // El "instalador" de una estacion suelta. No entrega datos de la fiesta: solo
  // el nombre, para que el icono se entienda. La maquina del empleado no tiene
  // la sesion de AK, asi que tiene que poder leerlo sin ella.
  '/api/manifest-estacion',
  '/api/whatsapp/webhook',
  '/api/payments/mercadopago/checkout',
  '/api/payments/mercadopago/status',
  '/api/payments/mercadopago/webhook',
  // Nuevas rutas exactas solicitadas
  '/api/suscribirse',
  '/api/suscribirse/baja',
  '/api/enlaces/clic',
  '/api/asistente/voz-en-vivo/cliente',
  '/api/simulador/medicion',
]);

export const BUDGET_VIEW_REGEX = /^\/presupuestos\/[^/]+\/ver\/?$/;

const PROTECTED_EVENT_ROUTES = [
  /^\/evento\/actual\/(?:checkin|mesa)\/?$/,
  /^\/evento\/barra\/[^/]+\/(?:barman|stats)\/?$/,
  /^\/evento\/dj\/[^/]+\/?$/,
  /^\/evento\/video-vida\/[^/]+\/?$/,
  /^\/evento\/en-vivo\/[^/]+\/organizador\/?$/,
  // La distribucion de mesas es una herramienta del equipo, enlazada desde el
  // planificador (`fiestas/nueva/invitados`). Vive bajo `/portal`, que es
  // publico por el portal del invitado, asi que sin esta linea cualquiera que
  // pusiera `/portal/mesas?fiestaId=...` veia la lista entera de invitados de
  // esa fiesta, con sus datos, sin estar logueado.
  /^\/portal\/mesas\/?$/,
  // El indice de Video de Vida es del equipo: lista las proximas fiestas con el
  // nombre del homenajeado y la fecha, y enlaza a pantallas internas. Estaba
  // abierto porque `/video-vida` es publico para que el CLIENTE suba sus fotos,
  // pero eso pasa en `/video-vida/<id>`, que sigue abierto igual que antes.
  /^\/video-vida\/?$/,
] as const;

export function isPublicPathPrefix(pathname: string) {
  if (PROTECTED_EVENT_ROUTES.some((pattern) => pattern.test(pathname))) return false;
  return PUBLIC_PATH_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
}

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_EXACT_PATHS.has(pathname) || isPublicPathPrefix(pathname);
}

export function esRutaPrivadaDelEquipo(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname) || isPublicPathPrefix(pathname)) {
    return false;
  }

  // Revisar si coincide con PROTECTED_EVENT_ROUTES o con prefijos protegidos del equipo
  for (const pattern of PROTECTED_EVENT_ROUTES) {
    if (pattern.test(pathname)) return true;
  }

  const prefijosPrivados = [
    '/admin',
    '/aprobaciones',
    '/asistente',
    '/auditoria',
    '/calendario',
    '/contabilidad',
    '/customers',
    '/empleados',
    '/empresa',
    '/eventos',
    '/fiestas/nueva',
    '/fiestas', // /fiestas a secas es pública (va antes); /fiestas/<id> es del equipo
    '/incidentes',
    '/invoices',
    '/mi-dia',
    '/pagos-rapidos',
    '/perfil',
    '/playbooks',
    '/presupuestos',
    '/proveedores',
    '/settings',
    '/agentes-autonomos',
    '/recursos-multi-evento',
    '/api',
    '/portal/mesas',
    '/video-vida',
    // Todo /evento que no esté en la lista pública es del equipo (como antes de la orden 380).
    '/evento',
    '/personal',
    '/recepcion',
    '/mantenimiento',
    '/signup',
    '/dashboard',
    '/marketing',
    '/mensajes',
    '/notas',
    '/tareas',
    '/compras',
    '/analytics',
    '/control-tower',
    '/prospectos',
    '/secretaria-ak',
  ];

  for (const p of prefijosPrivados) {
    if (p === '/presupuestos') {
      if (BUDGET_VIEW_REGEX.test(pathname)) continue;
      if (pathname.endsWith('/pdf') || pathname.endsWith('/resumen-imprimible')) continue;
    }
    if (pathname === p || pathname.startsWith(p + '/')) {
      return true;
    }
  }

  return false;
}

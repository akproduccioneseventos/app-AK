import type { Metadata } from 'next';

export interface SaltoServicePageConfig {
  slug: string;
  serviceTitle: string;
  metaTitle: string;
  metaDescription: string;
  h1: string;
  intro: string;
  primaryImage: string;
  secondaryImage: string;
  includes: string[];
  faqs: Array<{ question: string; answer: string }>;
  relatedLinks?: Array<{ title: string; href: string }>;
}

export const SALTO_SERVICES: Record<string, SaltoServicePageConfig> = {
  'fotocabina-salto': {
    slug: 'fotocabina-salto',
    serviceTitle: 'Fotocabina y Photobooth',
    metaTitle: 'Fotocabina en Salto Uruguay | AK Producciones',
    metaDescription: 'Alquiler de fotocabina y photobooth profesional para fiestas y casamientos en Salto, Uruguay. Impresión instantánea y recuerdos divertidos.',
    h1: 'Fotocabina y Photobooth en Salto',
    intro: 'Hacé que tus invitados se lleven el mejor recuerdo impreso de tu fiesta en Salto. Nuestras fotocabinas modernas y cabinas tipo Vogue ofrecen fotos de alta calidad al instante, accesorios divertidos y asistentes durante todo el evento.',
    primaryImage: '/media/catalogo-servicios/fotografia_cabina_img_252_p27_x1692.jpeg',
    secondaryImage: '/media/catalogo-servicios/photobooth-vogue-01.jpeg',
    includes: [
      'Impresión ilimitada o por pack durante toda la fiesta',
      'Diseño personalizado de tira o postal con la fecha y nombres',
      'Caja de accesorios divertidos y carteles temáticos',
      'Operador profesional presente durante todo el servicio',
      'Galería digital en línea para descargar todas las fotos post-evento'
    ],
    faqs: [
      {
        question: '¿Cuántas fotos se pueden imprimir en la fotocabina?',
        answer: 'Ofrecemos impresión instantánea de alta velocidad para que todos los invitados puedan llevarse su recuerdo impreso sin esperas largas.'
      },
      {
        question: '¿Incluye operador durante la fiesta?',
        answer: 'Sí, un operador capacitado acompaña la cabina en todo momento para ayudar a los invitados y asegurar el correcto funcionamiento.'
      },
      {
        question: '¿Se puede personalizar el diseño de las fotos?',
        answer: 'Por supuesto. Diseñamos el marco de las fotos acorde a la temática de tu casamiento, cumpleaños o evento empresarial en Salto.'
      },
      {
        question: '¿Cómo se obtienen las fotos digitales después?',
        answer: 'Te entregamos un enlace con la galería digital completa de alta resolución para que compartas con familiares y amigos.'
      }
    ],
    relatedLinks: [
      { title: 'Plataforma 360 en Salto', href: '/plataforma-360-salto' },
      { title: 'DJ e Iluminación', href: '/dj-e-iluminacion-salto' },
      { title: 'Simulador de Presupuesto', href: '/simulador-de-presupuesto' }
    ]
  },
  'plataforma-360-salto': {
    slug: 'plataforma-360-salto',
    serviceTitle: 'Plataforma 360 y Video Booth',
    metaTitle: 'Plataforma 360 en Salto Uruguay | AK Producciones',
    metaDescription: 'Alquiler de plataforma 360 y video booth giratorio para eventos, 15 y casamientos en Salto. Videos en cámara lenta con música y efectos.',
    h1: 'Plataforma 360 y Video Booth en Salto',
    intro: 'Capturá los mejores videos en cámara lenta y con efectos profesionales. Nuestra plataforma 360 es el centro de atracción ideal para que tus invitados se luzcan bailando y divirtiéndose en Salto.',
    primaryImage: '/media/catalogo-servicios/fotografia_cabina_img_256_p27_x3827.jpeg',
    secondaryImage: '/media/catalogo-servicios/recepcion-display-evento-01.jpeg',
    includes: [
      'Plataforma vidriada robusta con brazo giratorio de alta velocidad',
      'Cámara de alta definición con iluminación LED integrada',
      'Musicalización y efectos especiales automáticos en cada video',
      'Asistente técnico especializado en pista',
      'Envío instantáneo de videos vía código QR o WhatsApp'
    ],
    faqs: [
      {
        question: '¿Cómo reciben los invitados sus videos 360?',
        answer: 'Al terminar su turno en la plataforma, los invitados escanean un código QR o reciben el video directamente para compartir en redes al instante.'
      },
      {
        question: '¿Cuánto espacio se necesita en el salón?',
        answer: 'Recomendamos un área libre de aproximadamente 3x3 metros cerca de la pista de baile o el recibimiento.'
      },
      {
        question: '¿Cuántas personas caben al mismo tiempo?',
        answer: 'Nuestra plataforma está diseñada para soportar cómodamente de 2 a 4 personas en simultáneo.'
      },
      {
        question: '¿Incluye operador?',
        answer: 'Sí, un operador coordina el ingreso y la salida de los invitados asegurando una experiencia dinámica y segura.'
      }
    ],
    relatedLinks: [
      { title: 'Fotocabina en Salto', href: '/fotocabina-salto' },
      { title: 'DJ e Iluminación', href: '/dj-e-iluminacion-salto' },
      { title: 'Simulador de Presupuesto', href: '/simulador-de-presupuesto' }
    ]
  },
  'dj-e-iluminacion-salto': {
    slug: 'dj-e-iluminacion-salto',
    serviceTitle: 'DJ e Iluminación Profesional',
    metaTitle: 'DJ e Iluminación en Salto Uruguay | AK Producciones',
    metaDescription: 'Servicio integral de Disc Jockey, sonido profesional e iluminación arquitectónica y robótica para fiestas y casamientos en Salto.',
    h1: 'DJ e Iluminación Profesional en Salto',
    intro: 'Hacé vibrar tu pista de baile con el mejor sonido, luces robóticas de última generación y DJs profesionales con amplia trayectoria en eventos sociales y corporativos en Salto.',
    primaryImage: '/media/catalogo-servicios/discoteca-salon-ak-02.jpeg',
    secondaryImage: '/media/catalogo-servicios/xv-pista-iluminada-01.jpeg',
    includes: [
      'Equipamiento de sonido e iluminación de alta fidelidad',
      'Luces robóticas, cabezales móviles y efectos especiales para pista',
      'DJ profesional con repertorio adaptado a tus gustos musicales',
      'Prueba previa de sonido y coordinación de momentos clave de la fiesta',
      'Iluminación perimetral decorativa para ambientar el salón'
    ],
    faqs: [
      {
        question: '¿Podemos armar la lista de temas preferidos?',
        answer: 'Sí, nos reunimos previamente para conocer tus estilos musicales favoritos y armar un listado con los temas que no pueden faltar.'
      },
      {
        question: '¿Incluyen micrófonos para discursos o ceremonias?',
        answer: 'Sí, proveemos sistemas de micrófonos inalámbricos profesionales tanto para ceremonias como para los momentos importantes de la noche.'
      },
      {
        question: '¿Qué tipo de iluminación para salón ofrecen?',
        answer: 'Contamos con barras LED arquitectónicas para pintar las paredes del salón y tachos robotizados para la pista de baile.'
      },
      {
        question: '¿Trabajan en salones cerrados y al aire libre?',
        answer: 'Sí, nuestro equipamiento es versátil y se adapta tanto a salones tradicionales como a chacras o espacios abiertos en Salto.'
      }
    ],
    relatedLinks: [
      { title: 'Salón de Fiestas Club Uruguay', href: '/salon-de-fiestas-salto' },
      { title: 'Barra de Tragos', href: '/barra-de-tragos-salto' },
      { title: 'Simulador de Presupuesto', href: '/simulador-de-presupuesto' }
    ]
  },
  'barra-de-tragos-salto': {
    slug: 'barra-de-tragos-salto',
    serviceTitle: 'Barra de Tragos y Cocktails',
    metaTitle: 'Barra de Tragos en Salto Uruguay | AK Producciones',
    metaDescription: 'Barra de tragos con alcohol y sin alcohol, bartenders profesionales y coctelería de autor para fiestas, 15 y casamientos en Salto.',
    h1: 'Barra de Tragos y Cocktails en Salto',
    intro: 'Sorprendé a tus invitados con una barra de tragos dinámica, moderna y con coctelería de primer nivel. Bartenders profesionales, bebidas seleccionadas y opciones sin alcohol para toda la fiesta en Salto.',
    primaryImage: '/media/catalogo-servicios/barra-tragos-ak-01.jpeg',
    secondaryImage: '/media/catalogo-servicios/barra_tragos_img_289_p34_x1805.jpeg',
    includes: [
      'Barra móvil elegante con iluminación LED y diseño profesional',
      'Bartenders experimentados y veloces en la atención',
      'Insumos, frutas frescas, hielo y cristalería descartable o fina',
      'Coctelería clásica y tragos de autor personalizados',
      'Opción de tragos sin alcohol y licuados para invitados de todas las edades'
    ],
    faqs: [
      {
        question: '¿Qué incluye el servicio de barra de tragos?',
        answer: 'Incluye la estructura de la barra, bartenders, cristalería, frutas frescas, bebidas con y sin alcohol y todos los insumos necesarios para la noche.'
      },
      {
        question: '¿Se pueden solicitar tragos sin alcohol para jóvenes y niños?',
        answer: 'Sí, preparamos una amplia carta de cócteles frutales sin alcohol muy atractivos para adolescentes y menores.'
      },
      {
        question: '¿Cuántos bartenders atienden la barra?',
        answer: 'Asignamos la cantidad de bartenders profesionales necesaria según la cantidad de invitados confirmados para agilizar la atención.'
      },
      {
        question: '¿Se puede armar un trago exclusivo para los novios o cumpleañero?',
        answer: 'Por supuesto, diseñamos un trago temático personalizado con el nombre o color que elijas.'
      }
    ],
    relatedLinks: [
      { title: 'Catering en Salto', href: '/catering-salto' },
      { title: 'DJ e Iluminación', href: '/dj-e-iluminacion-salto' },
      { title: 'Simulador de Presupuesto', href: '/simulador-de-presupuesto' }
    ]
  },
  'catering-salto': {
    slug: 'catering-salto',
    serviceTitle: 'Catering y Servicio Gastronómico',
    metaTitle: 'Catering en Salto Uruguay | AK Producciones',
    metaDescription: 'Servicio de catering integral, recepción, plato principal, postres y mozos profesionales para eventos y casamientos en Salto.',
    h1: 'Catering y Servicio Gastronómico en Salto',
    intro: 'Disfrutá de una propuesta gastronómica exquisita elaborada con ingredientes frescos y de calidad. Desde recepción y lunch hasta cenas formales y servicio de mozos experimentados en Salto.',
    primaryImage: '/media/catalogo-servicios/catering-mesa-ak-01.jpeg',
    secondaryImage: '/media/catalogo-servicios/catering_img_074_p09_x1198.jpeg',
    includes: [
      'Menús variados adaptados a casamientos, 15 años y eventos corporativos',
      'Recepción con bocados calientes y fríos',
      'Platos principales elaborados y opciones vegetarianas / celíacas',
      'Personal de mozos y atención de salón uniformado',
      'Vajilla, cristalería y mantelería completa'
    ],
    faqs: [
      {
        question: '¿Tienen opciones para invitados celíacos o vegetarianos?',
        answer: 'Sí, preparamos menús especiales adaptados para celíacos, vegetarianos, veganos y otras restricciones alimentarias informadas en las confirmaciones.'
      },
      {
        question: '¿Qué incluye el servicio de mozos?',
        answer: 'Incluye personal de salón profesional encargado de la recepción, servicio de mesas o islas gastronómicas y el orden durante el evento.'
      },
      {
        question: '¿Se puede hacer una degustación previa?',
        answer: 'Coordinamos pruebas de menú para que puedas elegir con tranquilidad cada plato de tu celebración.'
      },
      {
        question: '¿Trabajan en nuestro salón o en el Club Uruguay?',
        answer: 'Brindamos el servicio tanto en nuestro salón principal Club Uruguay como en el salón o espacio que elijas en Salto.'
      }
    ],
    relatedLinks: [
      { title: 'Salón Club Uruguay', href: '/salon-de-fiestas-salto' },
      { title: 'Barra de Tragos', href: '/barra-de-tragos-salto' },
      { title: 'Simulador de Presupuesto', href: '/simulador-de-presupuesto' }
    ]
  },
  'decoracion-salto': {
    slug: 'decoracion-salto',
    serviceTitle: 'Decoración y Ambientación',
    metaTitle: 'Decoración en Salto Uruguay | AK Producciones',
    metaDescription: 'Ambientación y decoración integral para salones de fiestas, casamientos y 15 años en Salto, Uruguay. Diseños modernos y personalizados.',
    h1: 'Decoración y Ambientación de Fiestas en Salto',
    intro: 'Transformamos cada espacio en un lugar único y sofisticado. Creamos ambientaciones a medida con iluminación decorativa, arreglos florales, mobiliario y detalles estéticos para tu fiesta en Salto.',
    primaryImage: '/media/catalogo-servicios/decoracion-boda-mesa-01.jpeg',
    secondaryImage: '/media/catalogo-servicios/decoracion-xv-lila-01.jpeg',
    includes: [
      'Ambientación integral del salón (mesas principal, invitados y recibimiento)',
      'Diseño floral y centros de mesa personalizados',
      'Mobiliario destacado y livings para sector de relax',
      'Telas, senderos y detalles estéticos acordes a la temática',
      'Armado y desarme completo a cargo de nuestro equipo'
    ],
    faqs: [
      {
        question: '¿Se pueden elegir los colores y estilo de decoración?',
        answer: 'Sí, diseñamos la ambientación basándonos en tus gustos, temática y paleta de colores preferida para el evento.'
      },
      {
        question: '¿Incluye el armado y retiro de la decoración?',
        answer: 'Por supuesto, nuestro equipo se encarga de montar todo antes de que lleguen los invitados y retirarlo al finalizar.'
      },
      {
        question: '¿Trabajan en el Club Uruguay y otros salones?',
        answer: 'Decoramos tanto los espacios de nuestro salón principal como cualquier otro salón, chacra o domicilio particular en Salto.'
      },
      {
        question: '¿Ofrecen mesas principales y rincones fotográficos?',
        answer: 'Sí, armamos mesas principales destacadas y espacios escenográficos ideales para fotos con invitados.'
      }
    ],
    relatedLinks: [
      { title: 'Salón de Fiestas Club Uruguay', href: '/salon-de-fiestas-salto' },
      { title: 'DJ e Iluminación', href: '/dj-e-iluminacion-salto' },
      { title: 'Simulador de Presupuesto', href: '/simulador-de-presupuesto' }
    ]
  },
  'salon-de-fiestas-salto': {
    slug: 'salon-de-fiestas-salto',
    serviceTitle: 'Salón de Fiestas Club Uruguay',
    metaTitle: 'Salón de Fiestas en Salto Uruguay | Club Uruguay',
    metaDescription: 'Alquiler del histórico Salón de Fiestas Club Uruguay en Salto, Uruguay. Capacidad de 50 a 250 personas, pleno centro (Uruguay 754).',
    h1: 'Salón de Fiestas Club Uruguay en Salto',
    intro: 'Ubicado en el corazón de Salto (Uruguay 754), el histórico Salón de Fiestas Club Uruguay ofrece una capacidad de 50 a 250 personas según el montaje, arquitectura elegante y todas las comodidades para casamientos, 15 años y eventos corporativos.',
    primaryImage: '/media/catalogo-servicios/salon-discoteca-ak-01.jpeg',
    secondaryImage: '/media/catalogo-servicios/discoteca-iluminacion-bolas-01.jpeg',
    includes: [
      'Ubicación céntrica privilegiada en Uruguay 754, Salto',
      'Capacidad flexible de 50 a 250 personas según el tipo de montaje',
      'Pista de baile equipada con sonido e iluminación profesional',
      'Climatización central y confort para invitados',
      'Articulación directa con catering, decoración y servicios de AK Producciones'
    ],
    faqs: [
      {
        question: '¿Dónde está ubicado el salón Club Uruguay?',
        answer: 'Nos encontramos en pleno centro de la ciudad de Salto, en calle Uruguay 754, con fácil acceso para todos tus invitados.'
      },
      {
        question: '¿Cuál es la capacidad de personas?',
        answer: 'El salón cuenta con una capacidad versátil de 50 a 250 personas según el tipo de montaje elegido (banquete formal, cóctel o fiesta)'
      },
      {
        question: '¿Se pueden contratar servicios adicionales en el mismo lugar?',
        answer: 'Sí, al trabajar junto a AK Producciones podés coordinar salón, catering, DJ, decoración y fotocabina en un solo lugar.'
      },
      {
        question: '¿Cómo puedo visitar el salón?',
        answer: 'Podés agendar una reunión o coordinar una visita mediante nuestro simulador o contactándonos por WhatsApp.'
      }
    ],
    relatedLinks: [
      { title: 'Conocer más sobre Club Uruguay', href: '/club-uruguay' },
      { title: 'Catering en Salto', href: '/catering-salto' },
      { title: 'Simulador de Presupuesto', href: '/simulador-de-presupuesto' }
    ]
  }
};

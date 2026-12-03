import 'server-only';
import { hoyEnUruguay } from '@/lib/utils';

import { z } from 'zod';
import { geminiProModel, getEffectiveGeminiModelForAgent } from '@/ai/genkit';
import { MODELOS_GEMINI } from '@/ai/modelos';
import { pedirTexto } from '@/ai/cerebro';
import { readData, writeData } from '@/lib/data-service';
import { uploadToStorage } from '@/lib/firebase/storage';
import { fotoDeLaNota } from '@/lib/blog/foto-de-la-nota';
import { DATOS_DE_AK_PARA_EL_BLOG, textoQuePromete, corregirPromesasDelBlog } from '@/lib/blog/sin-promesas';
import { marcarFallo } from '@/lib/automatico/tareas-automaticas';
import { claveDeTema, esNotaPublicableEnSitemap } from '@/lib/blog/nota-principal';
import { recortarDescripcionSeo } from '@/lib/seo/recortar';
import { blogPosts as staticBlogPosts } from '@/data/blog-posts';
import type { BlogPost } from '@/types/blog';
import type { SocialPost } from '@/types/social-media';

const BLOG_FILE = 'blog-posts.json';

const blogPostSchema = z.object({
  slug: z.string().describe('URL friendly slug, e.g. como-organizar-boda-sin-estres'),
  title: z.string().describe('Attractive title for the post'),
  excerpt: z.string().describe('Short 1-2 sentence introduction'),
  category: z.enum(['Organizacion', 'Presupuesto', 'Catering', 'XV anos', 'Bodas', 'Checklists']),
  readTime: z.string().describe('Reading time estimate, e.g. 5 min'),
  accent: z.string().describe('Tailwind gradient classes, e.g. from-purple-700 to-slate-950'),
  icon: z.string().describe('Name of a Lucide icon, e.g. CalendarCheck, Heart, Utensils, ClipboardCheck'),
  takeaway: z.string().describe('Main takeaway or conclusion of the post'),
  ctaLabel: z.string().describe('Short action label that invites the reader to calculate their event budget with AK'),
  ctaMessage: z.string().describe('Short commercial message that naturally connects the article with AK Producciones'),
  sections: z.array(
    z.object({
      heading: z.string().describe('Section subtitle'),
      body: z.array(z.string()).describe('List of paragraphs for this section'),
    })
  ).describe('3 main sections of content'),
  checklist: z.array(z.string()).describe('List of 4-5 practical checklist items'),
  imagePrompt: z.string().describe('Spanish prompt for a photorealistic, horizontal editorial cover image without text or logos'),
  imageAlt: z.string().describe('Short accessible description in Spanish of the cover image'),
});

const TOPIC_SEEDS = [
  'tendencias en barras de tragos y cocteleria para eventos nocturnos en Salto',
  'como calcular el presupuesto de catering para una fiesta de 15 anos sin sorpresas',
  'el rol de la iluminacion robotizada y pantallas LED en la atmosfera de un casamiento',
  'ideas originales de animacion y cabinas de fotos para divertir a los invitados',
  'checklist de las 10 cosas clave para coordinar la semana previa a la fiesta',
  'menu formal versus islas de finger food: ventajas del catering moderno',
  'consejos de seguridad, potencia electrica y acustica al elegir tu salon en Uruguay',
  'como armar la distribucion de mesas para que todos los invitados se sientan comodos',
  'ideas creativas de cotillon tecnologico e iluminacion fluorescente para Neon Party',
  'como planificar las tandas de baile y momentos emotivos para mantener la energia alta',
];

function normalizeTopic(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function topicIsRepresented(topic: string, post: BlogPost) {
  const topicKey = normalizeTopic(topic);
  if (post.topicKey === topicKey) return true;
  if (claveDeTema(topic) && claveDeTema(post.slug) === claveDeTema(topic)) return true;

  const topicTerms = topicKey.split('-').filter((term) => term.length >= 6);
  const postText = normalizeTopic(`${post.title} ${post.excerpt}`);
  return topicTerms.filter((term) => postText.includes(term)).length >= 2;
}

function buscarNotaDelMismoTema(
  existingPosts: BlogPost[],
  slug: string,
  hoy: string,
): BlogPost | undefined {
  const clave = claveDeTema(slug);
  if (!clave) return undefined;
  const baseEstatica = Array.isArray(staticBlogPosts) ? staticBlogPosts : [];
  const todas = [...baseEstatica, ...existingPosts];
  return todas.find(
    (nota) =>
      Boolean(nota?.slug) &&
      esNotaPublicableEnSitemap(nota, hoy) &&
      claveDeTema(nota.slug) === clave,
  );
}

function selectUnusedTopic(posts: BlogPost[], daySeed: number, extraOffset = 0) {
  for (let offset = extraOffset; offset < TOPIC_SEEDS.length + extraOffset; offset += 1) {
    const topic = TOPIC_SEEDS[(daySeed + offset) % TOPIC_SEEDS.length];
    if (!posts.some((post) => topicIsRepresented(topic, post))) return topic;
  }
  return TOPIC_SEEDS[(daySeed + extraOffset) % TOPIC_SEEDS.length];
}

function safeSlug(value: string) {
  return normalizeTopic(value).slice(0, 90) || `consejos-ak-${Date.now()}`;
}

/**
 * La foto de la nota: siempre una foto real de una fiesta de AK.
 *
 * Antes se pedia una imagen inventada y el catalogo era solo el plan B. Se dio
 * vuelta a proposito: una foto real de la barra montada en Salto muestra el
 * producto que se puede contratar, y una imagen generada no muestra nada. Ademas
 * generar una imagen por nota era la parte cara de la nota entera.
 *
 * El detalle del criterio, en `src/lib/blog/foto-de-la-nota.ts`.
 */
async function createBlogImage(options: {
  slug: string;
  title: string;
  category: BlogPost['category'];
  prompt: string;
  alt: string;
}): Promise<NonNullable<BlogPost['image']>> {
  const foto = fotoDeLaNota({
    slug: options.slug,
    title: options.title,
    category: options.category,
  });

  return {
    url: foto.url,
    // El texto alternativo describe lo que se ve, no repite el titulo: es lo que
    // lee Google y lo que escucha quien no puede ver la pantalla.
    alt: foto.alt,
    source: 'catalog',
  };
}

async function saveGeneratedBlogPost(post: BlogPost, existingPosts?: BlogPost[]) {
  const posts = existingPosts ?? await readData<BlogPost[]>(BLOG_FILE, []);
  const idx = posts.findIndex((item) => item.slug === post.slug);
  if (idx >= 0) posts[idx] = post;
  else posts.unshift(post);
  await writeData(BLOG_FILE, posts);
}

async function savePostAndSocial(post: BlogPost, existingPosts?: BlogPost[]) {
  await saveGeneratedBlogPost(post, existingPosts);

  const socialText = [
    'Nuevo articulo en nuestro blog:',
    `"${post.title}"`,
    '',
    `Consejo clave: ${post.takeaway}`,
    '',
    `Lee los consejos completos y usa el simulador de presupuestos en https://akproducciones.uy/blog/${post.slug}`,
    '',
    '#akproducciones #eventos #salto #uruguay #catering #bodas',
  ].join('\n');

  const newSocialPost: SocialPost = {
    id: `post_cron_${Date.now()}`,
    platform: 'Instagram',
    isGeneralCampaign: true,
    publishDate: new Date().toISOString(),
    text: socialText,
    link: `https://akproducciones.uy/blog/${post.slug}`,
    mediaUrl: post.image?.url || '',
    mediaType: 'image',
    status: 'Programado',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const socialPosts = await readData<SocialPost[]>('social-posts.json', []);
  socialPosts.unshift(newSocialPost);
  await writeData('social-posts.json', socialPosts);

  return {
    blogPost: {
      slug: post.slug,
      title: post.title,
      category: post.category,
    },
    post,
    socialPost: {
      id: newSocialPost.id,
      platform: newSocialPost.platform,
    },
  };
}

export async function generarNotaDeConsejo(options?: { offset?: number; fecha?: Date }) {
  const existingPosts = [...await readData<BlogPost[]>(BLOG_FILE, [])];
  const date = options?.fecha ?? new Date();
  const daySeed = date.getDate() + date.getMonth() * 31 + (date.getFullYear() % 100) * 365;
  const selectedTopic = selectUnusedTopic(existingPosts, daySeed, options?.offset ?? 0);
  const selectedTopicKey = normalizeTopic(selectedTopic);

  let notasInvestigacion = '';
  let fuentesInvestigacion: string[] = [];
  try {
    const modelInvestigacion = await getEffectiveGeminiModelForAgent('marketing', { deep: true });
    const researchResult = await pedirTexto({
      prompt: `Investigá qué recomiendan páginas de organización de eventos sobre: "${selectedTopic}". Mencioná recomendaciones prácticas y las fuentes consultadas.`,
      quien: 'nota-del-blog',
      incluirReglas: false,
      modelos: [modelInvestigacion, ...MODELOS_GEMINI.profundo],
      config: {
        googleSearchRetrieval: {},
      },
    });

    notasInvestigacion = researchResult.ok ? researchResult.texto : '';
    const groundingMetadata = researchResult.ok ? (researchResult.custom?.candidates?.[0]?.groundingMetadata || researchResult.raw?.candidates?.[0]?.groundingMetadata) : undefined;
    const webSearchSources = groundingMetadata?.groundingChunks?.map((c: any) => c.web?.uri).filter(Boolean) || [];
    if (webSearchSources.length > 0) {
      fuentesInvestigacion = Array.from(new Set(webSearchSources)) as string[];
    }
  } catch (error) {
    console.warn('[blog-ai-generator] Falló la investigación previa con búsqueda web. Se continuará sólo con datos oficiales de AK.', error);
    notasInvestigacion = '';
    fuentesInvestigacion = [];
  }

  const prompt = `Genera un articulo de blog educativo y muy util para clientes de eventos sobre: "${selectedTopic}".
El articulo debe ayudar al cliente a tomar decisiones inteligentes y evitar errores costosos en su fiesta en Uruguay, especialmente en Salto.
Redactalo en espanol rioplatense, cercano y natural, usando palabras como "tenes", "salon", "quinceanera", "bodas" y "barra".
Inclui palabras clave de busqueda SEO para posicionamiento en Salto, Uruguay.
Al final, inclui una llamada clara a usar el Simulador de Presupuestos de AK Producciones para disenar su fiesta gratis.
No repitas temas ni enfoques de articulos ya publicados. La portada debe ilustrar el tema, sin texto sobre la imagen.
Es obligatorio que el resultado respete el esquema JSON especificado.

REGLAS DE SEGURIDAD Y RESPALDO (OBLIGATORIAS):
- No prometas plazos, garantías, resultados ni seguridad. No escribas 'garantía', 'garantizado', 'congelar', 'congelá', 'congel', 'cuotas fijas', '24/7', 'cero fallas', 'seguro para interiores' ni 'te aseguramos'.
- No inventes estadísticas ni preferencias de clientes: nada de 'la mayoría de los clientes', 'la opción preferida' ni porcentajes que no te dimos.
- Las cantidades (bebida, hielo, comida) son orientativas: decilo en el mismo párrafo.
${notasInvestigacion ? `\nNotas de investigación de eventos:\n${notasInvestigacion}\n` : ''}
Datos oficiales de AK Producciones:
${DATOS_DE_AK_PARA_EL_BLOG}

Regla: Usá sólo lo que dicen estas notas y estos datos. Si algo no está, no lo afirmes.`;

  const modelGeneracion = await getEffectiveGeminiModelForAgent('marketing', { deep: true });
  const result = await pedirTexto({
    prompt,
    quien: 'nota-del-blog',
    incluirReglas: false,
    modelos: [modelGeneracion, ...MODELOS_GEMINI.profundo],
    output: {
      schema: blogPostSchema,
    },
  });

  const generated = result.ok ? (result.output as z.infer<typeof blogPostSchema> | undefined) : undefined;
  if (!generated) {
    throw new Error((!result.ok && result.error) || 'La generacion de IA no devolvio contenido estructurado.');
  }

  const serialized = JSON.stringify(generated);
  const promesaDetectada = textoQuePromete(serialized);
  if (promesaDetectada) {
    console.error('[blog-ai-generator] El artículo generado contiene promesas no permitidas:', promesaDetectada);
    throw new Error(`El artículo contiene promesas no permitidas: ${promesaDetectada}`);
  }

  const slug = safeSlug(generated.slug || generated.title);
  const fechaUy = options?.fecha ? hoyEnUruguay(options.fecha) : hoyEnUruguay();
  const notaExistente = buscarNotaDelMismoTema(existingPosts, slug, fechaUy);
  if (notaExistente) {
    console.warn('[blog-ai-generator] ya existe una nota de ese tema:', {
      slug,
      existente: notaExistente.slug,
    });
    return {
      skipped: true as const,
      reason: 'ya existe una nota de ese tema',
      existingSlug: notaExistente.slug,
      blogPost: undefined,
      socialPost: undefined,
    };
  }

  const image = await createBlogImage({
    slug,
    title: generated.title,
    category: generated.category,
    prompt: generated.imagePrompt,
    alt: generated.imageAlt,
  });

  const post: BlogPost = {
    slug,
    title: generated.title,
    excerpt: recortarDescripcionSeo(generated.excerpt),
    category: generated.category,
    readTime: generated.readTime,
    // Fecha de Uruguay: con la de Greenwich, una nota de la noche salía con la fecha de mañana.
    publishedAt: fechaUy,
    accent: generated.accent,
    icon: generated.icon,
    takeaway: generated.takeaway,
    sections: generated.sections,
    checklist: generated.checklist,
    relatedSlugs: [],
    image,
    cta: {
      label: generated.ctaLabel.trim().slice(0, 80) || 'Simular mi presupuesto',
      href: '/simulador-de-presupuesto',
      message: generated.ctaMessage.trim().slice(0, 240),
    },
    topicKey: selectedTopicKey,
    tipoNota: 'consejo',
    status: 'published',
    autor: 'ia',
    fuentes: fuentesInvestigacion.length > 0 ? fuentesInvestigacion : undefined,
  };

  return savePostAndSocial(post, existingPosts);
}

export async function generarNotaDeTendencias(options?: { offset?: number; fecha?: Date }) {
  const existingPosts = [...await readData<BlogPost[]>(BLOG_FILE, [])];
  let notasInvestigacion = '';
  let fuentesInvestigacion: string[] = [];

  try {
    const modelInvestigacion = await getEffectiveGeminiModelForAgent('marketing', { deep: true });
    const researchResult = await pedirTexto({
      prompt: `Investigá tendencias y novedades mundiales publicadas en los últimos 30 días sobre bodas, fiestas de 15 años y eventos (decoración, música, comida, catering y tecnología en eventos). Mencioná las novedades encontradas y detallá cada fuente consultada con su enlace web.`,
      quien: 'nota-del-blog',
      incluirReglas: false,
      modelos: [modelInvestigacion, ...MODELOS_GEMINI.profundo],
      config: {
        googleSearchRetrieval: {},
      },
    });
    if (!researchResult.ok) throw new Error(researchResult.error);

    notasInvestigacion = researchResult.texto || '';
    const groundingMetadata = researchResult.custom?.candidates?.[0]?.groundingMetadata || researchResult.raw?.candidates?.[0]?.groundingMetadata;
    const webSearchSources = groundingMetadata?.groundingChunks?.map((c: any) => c.web?.uri).filter(Boolean) || [];
    const directSources: string[] = (researchResult as any).fuentes || (researchResult as any).sources || [];
    const urlsInText: string[] = notasInvestigacion.match(/https?:\/\/[^\s\)\],]+/g) || [];
    fuentesInvestigacion = Array.from(new Set([...webSearchSources, ...directSources, ...urlsInText]));
  } catch (error) {
    console.warn('[blog-ai-generator] Falló la investigación de tendencias mundiales:', error);
    await marcarFallo(
      'generate-blog-post',
      'Falló la investigación web de tendencias mundiales: ' + (error instanceof Error ? error.message : String(error))
    );
    return await generarNotaDeConsejo(options);
  }

  if (fuentesInvestigacion.length < 2) {
    await marcarFallo(
      'generate-blog-post',
      `Menos de 2 fuentes encontradas en tendencias mundiales (se encontraron ${fuentesInvestigacion.length})`
    );
    return await generarNotaDeConsejo(options);
  }

  const prompt = `Genera un articulo de blog sobre tendencias y novedades mundiales recientes de fiestas, bodas y 15 años de los ultimos 30 dias adaptadas a Salto, Uruguay.
El articulo debe ayudar al cliente a conocer novedades mundiales y ver como aplicarlas de forma inteligente a su evento.
Redactalo en espanol rioplatense, cercano y natural, usando palabras como "tenes", "salon", "quinceanera", "bodas" y "barra".

REGLAS OBLIGATORIAS:
- Cada novedad nombra de dónde sale (la fuente). No inventes noticias, cifras, marcas ni famosos que no estén en las fuentes.
- Adaptá a Salto: "¿cómo se aplica esto en tu fiesta?".
- CIERRE QUE VENDE: El último apartado debe llevar a AK Producciones con una llamada clara a usar el Simulador de Presupuestos para armar su fiesta gratis.
- Sin promesas: No garantices plazos, garantías, resultados ni seguridad. No escribas 'garantía', 'garantizado', 'sin riesgos', etc.

Fuentes consultadas:
${fuentesInvestigacion.join('\n')}

Notas de investigación:
${notasInvestigacion}

Datos oficiales de AK Producciones:
${DATOS_DE_AK_PARA_EL_BLOG}`;

  const modelGeneracion = await getEffectiveGeminiModelForAgent('marketing', { deep: true });
  const result = await pedirTexto({
    prompt,
    quien: 'nota-del-blog',
    incluirReglas: false,
    modelos: [modelGeneracion, ...MODELOS_GEMINI.profundo],
    output: {
      schema: blogPostSchema,
    },
  });

  const generated = result.ok ? (result.output as z.infer<typeof blogPostSchema> | undefined) : undefined;
  if (!generated) {
    throw new Error((!result.ok && result.error) || 'La generacion de IA no devolvio contenido estructurado.');
  }

  const slug = safeSlug(generated.slug || generated.title);
  const fechaUy = options?.fecha ? hoyEnUruguay(options.fecha) : hoyEnUruguay();
  const notaExistente = buscarNotaDelMismoTema(existingPosts, slug, fechaUy);
  if (notaExistente) {
    console.warn('[blog-ai-generator] ya existe una nota de ese tema:', {
      slug,
      existente: notaExistente.slug,
    });
    return {
      skipped: true as const,
      reason: 'ya existe una nota de ese tema',
      existingSlug: notaExistente.slug,
      blogPost: undefined,
      socialPost: undefined,
    };
  }

  const image = await createBlogImage({
    slug,
    title: generated.title,
    category: generated.category,
    prompt: generated.imagePrompt,
    alt: generated.imageAlt,
  });

  const mesUy = fechaUy.slice(0, 7);
  const topicKey = `${normalizeTopic(generated.title || 'tendencias')}-${mesUy}`;

  const rawPost: BlogPost = {
    slug,
    title: generated.title,
    excerpt: recortarDescripcionSeo(generated.excerpt),
    category: generated.category,
    readTime: generated.readTime,
    publishedAt: fechaUy,
    accent: generated.accent,
    icon: generated.icon,
    takeaway: generated.takeaway,
    sections: generated.sections,
    checklist: generated.checklist,
    relatedSlugs: [],
    image,
    cta: {
      label: generated.ctaLabel.trim().slice(0, 80) || 'Simular mi presupuesto',
      href: '/simulador-de-presupuesto',
      message: generated.ctaMessage.trim().slice(0, 240) || 'Armá tu fiesta gratis en el simulador.',
    },
    topicKey,
    tipoNota: 'tendencia',
    status: 'published',
    autor: 'ia',
    fuentes: fuentesInvestigacion,
  };

  const [postCorregido] = corregirPromesasDelBlog([rawPost]);
  const post = postCorregido || rawPost;

  // Cierre que vende: asegurar llamada al simulador en el último apartado
  if (post.sections && post.sections.length > 0) {
    const lastSection = post.sections[post.sections.length - 1];
    const cuerpo = (lastSection.body || []).join(' ');
    if (!/simulador/i.test(cuerpo)) {
      lastSection.body.push(
        'Para probar estas tendencias y armar los números de tu fiesta en Salto, probá el Simulador de Presupuestos de AK Producciones.',
      );
    }
  }

  return savePostAndSocial(post, existingPosts);
}

export async function generateBlogPostAndSocialDraft(options?: {
  offset?: number;
  tipo?: 'consejo' | 'tendencia';
  fecha?: Date;
}) {
  if (options?.tipo === 'consejo') {
    return generarNotaDeConsejo(options);
  }
  if (options?.tipo === 'tendencia') {
    return generarNotaDeTendencias(options);
  }

  const fechaStr = options?.fecha ? hoyEnUruguay(options.fecha) : hoyEnUruguay();
  const dia = parseInt(fechaStr.slice(8, 10), 10);
  const esDiaImpar = dia % 2 !== 0;

  if (esDiaImpar) {
    return generarNotaDeTendencias(options);
  }
  return generarNotaDeConsejo(options);
}

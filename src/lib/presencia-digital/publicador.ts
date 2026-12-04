/**
 * El publicador de redes: quien de verdad manda el posteo a Facebook e Instagram.
 *
 * Por que vive aca y no en `src/app/actions`: todo lo que se exporta desde un
 * archivo de acciones queda abierto al publico. Este ejecutor no pide permiso
 * (la tarea programada no tiene sesion), asi que exportarlo desde una accion
 * dejaba publicar en las redes de la empresa a cualquiera de afuera. Aca adentro
 * lo usan la accion `publishApprovedSocialPost` (que si pide permiso) y la tarea
 * programada, y nadie mas.
 */

import type { PlatformName } from '@/types/presencia-digital';
import type { SocialPost, SocialPlatform } from '@/types/social-media';
import type { SocialConnection } from '@/types/settings';
import { readData, writeData, createDataItem, mutateDataItem } from '@/lib/data-service';
import { AsyncMutex } from '@/lib/mutex';
import {
  publishToFacebookPage,
  publishToInstagramBusiness,
} from '@/lib/social-media/meta-publisher';
import { publishToTikTok } from '@/lib/social-media/tiktok-publisher';
import { publishToYouTube } from '@/lib/social-media/youtube-publisher';
import { publishToGoogleBusiness } from '@/lib/social-media/google-business-publisher';
import { publishToPinterest } from '@/lib/social-media/pinterest-publisher';
import { publishToThreads } from '@/lib/social-media/threads-publisher';
import { publishToX } from '@/lib/social-media/x-publisher';
import { publishToUnifiedGateway } from '@/lib/social-media/unified-gateway-publisher';
import { mejorHorario, type ResultadoMejorHorario } from '@/lib/presencia-digital/mejor-horario';
import { getUruguayParts } from '@/lib/utils';
import { exigirQueNoSalgaAfuera } from '@/lib/auth/solo-lectura';
import { sendMetaWhatsAppMessage } from '@/lib/whatsapp/meta-sender';
import { AK_WHATSAPP_NUMBER } from '@/lib/public-contact';
import { fotosPromocionalesDeFiesta } from '@/lib/asistente/comercial-borrador';
import * as logger from '@/lib/logger';
import { esLecturaFallida } from '@/lib/marca-de-lectura';

const POSTS_FILE = 'social-posts.json';
const CONNECTIONS_FILE = 'social-connections.json';
const MAX_POR_CORRIDA_DEFAULT = 3;
const POSTS_COLLECTION = 'social_posts';
/** Un reclamo de publicación vence solo, para que un corte del servidor no deje el posteo trabado. */
const VENCIMIENTO_RECLAMO_MS = 15 * 60 * 1000;
const turnoDeReclamos = new AsyncMutex();

function corregirEnlacesBlog(texto: string): string {
  return texto.replace(/\/public\/blog\//g, '/blog/');
}

function normalizarEnlacesBlogPost(post: SocialPost): SocialPost {
  const text = typeof post.text === 'string' ? corregirEnlacesBlog(post.text) : post.text;
  const link = typeof post.link === 'string' ? corregirEnlacesBlog(post.link) : post.link;
  if (text === post.text && link === post.link) return post;
  return { ...post, text, link };
}

function reclamoVigente(p: SocialPost, ahoraMs: number): boolean {
  if (!p.publicandoDesde) return false;
  const desde = new Date(p.publicandoDesde).getTime();
  return !Number.isNaN(desde) && ahoraMs - desde < VENCIMIENTO_RECLAMO_MS;
}

/**
 * Cambia un posteo de forma atómica (en la transacción de la base si existe; si no,
 * leyendo y escribiendo dentro del turno). `cambiar` devuelve null para no tocar nada.
 */
async function mutarPosteo(
  postId: string,
  cambiar: (p: SocialPost) => SocialPost | null,
): Promise<SocialPost | null> {
  // Con base, SOLO la transacción: si falla, no se reescribe la lista entera (pisaría lo que otro
  // guardó). El modo de archivos locales no tiene transacción y se cuida con el turno.
  if (process.env.AK_USE_LOCAL_JSON_ONLY !== 'true' && typeof mutateDataItem === 'function') {
    return mutateDataItem<SocialPost>(POSTS_FILE, POSTS_COLLECTION, postId, cambiar);
  }
  {
    const posts = await readData<SocialPost[]>(POSTS_FILE, []);
    const idx = posts.findIndex((p) => p.id === postId);
    if (idx === -1) return null;
    const nuevo = cambiar(posts[idx]);
    if (!nuevo) return null;
    posts[idx] = nuevo;
    await writeData(POSTS_FILE, posts, (a, b) => new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime());
    return nuevo;
  }
}

/** Reclama el posteo antes de publicar. Sólo quien lo gana lo publica. */
async function reclamarPosteo(postId: string, ahora: Date): Promise<boolean> {
  // Si no se puede reclamar (la base no contesta), no se publica: mejor tarde que dos veces.
  return turnoDeReclamos.runExclusive(async () => {
    const ganado = await mutarPosteo(postId, (p) => {
      if (p.status !== 'Programado' || p.publishId || reclamoVigente(p, ahora.getTime())) return null;
      return { ...p, publicandoDesde: ahora.toISOString() };
    });
    return Boolean(ganado);
  }).catch(() => false);
}

/**
 * Reclamo de una publicación MANUAL ("publicar ahora"): vale para cualquier posteo que no
 * esté publicado ni reclamado. Sin esto dos toques a la vez lo mandaban dos veces a la red
 * (Codex, auditoría 81, retest). La vuelta programada reclama con su propia regla y le avisa
 * a `publishPostInternal` que ya lo tiene, para no reclamar dos veces.
 */
async function reclamarParaPublicarAhora(postId: string, ahora: Date): Promise<boolean> {
  return turnoDeReclamos.runExclusive(async () => {
    const ganado = await mutarPosteo(postId, (p) => {
      if (p.status === 'Publicado' || reclamoVigente(p, ahora.getTime())) return null;
      return { ...p, publicandoDesde: ahora.toISOString() };
    });
    return Boolean(ganado);
  }).catch(() => false);
}

async function soltarReclamo(postId: string): Promise<void> {
  await turnoDeReclamos.runExclusive(async () => {
    await mutarPosteo(postId, (p) => {
      if (!p.publicandoDesde) return null;
      const { publicandoDesde: _quitar, ...resto } = p;
      void _quitar;
      return resto as SocialPost;
    });
  // no pasa nada si falla: el reclamo vence solo a los 15 minutos.
  }).catch(() => {});
}

export interface PublicarResultado {
  success: boolean;
  publishedTo?: string[];
  enProceso?: string[];
  failedPlatforms?: Array<{ platform: string; reason: string }>;
  readyForManualCopy?: boolean;
  post?: SocialPost;
  error?: string;
}

/**
 * Ejecutor interno de publicación de posteos sociales.
 * No requiere sesión interactiva para poder ser invocado de forma desatendida por el cron.
 * Conecta con APIs oficiales gratuitas (Meta, TikTok, YouTube, Google, Pinterest, Threads, X)
 * y pasarela unificada (n8n, Make, Upload-Post, Postiz).
 * Si no hay credenciales directas, marca el posteo como 'Listo para copiar' con atajos de 1 toque.
 */
export async function publishPostInternal(
  postId: string,
  targetPlatforms?: PlatformName[],
  opciones?: { yaReclamado?: boolean },
): Promise<PublicarResultado> {
  await exigirQueNoSalgaAfuera();
  if (!opciones?.yaReclamado) {
    const ganado = await reclamarParaPublicarAhora(postId, new Date());
    if (!ganado) {
      return {
        success: false,
        error: 'Esta publicación ya se está mandando o ya salió. Esperá un momento y fijate el estado.',
      };
    }
    try {
      return await publicarSinReclamo(postId, targetPlatforms);
    } finally {
      await soltarReclamo(postId);
    }
  }
  return publicarSinReclamo(postId, targetPlatforms);
}

async function publicarSinReclamo(
  postId: string,
  targetPlatforms?: PlatformName[],
): Promise<PublicarResultado> {
  try {
    const posts = await readData<SocialPost[]>(POSTS_FILE, []);
    const postIndex = posts.findIndex((p) => p.id === postId);

    if (postIndex === -1) {
      return { success: false, error: 'Publicación no encontrada.' };
    }

    const targetPost = normalizarEnlacesBlogPost(posts[postIndex]);

    if (targetPost.sourceId?.endsWith('-video-guion') && !targetPost.mediaUrl) {
      return { success: false, error: 'Este borrador es solo un guion: falta crear y adjuntar el archivo de video.' };
    }
    const promotionalPhotoIds = (targetPost as SocialPost & { promotionalPhotoIds?: string[] }).promotionalPhotoIds;
    if (Array.isArray(promotionalPhotoIds) && promotionalPhotoIds.length > 0) {
      const { validarFotosPromocionalesAlEnviar } = await import('@/lib/asistente/comercial-borrador');
      const consent = await validarFotosPromocionalesAlEnviar(promotionalPhotoIds);
      if (!consent.allowed) {
        return { success: false, error: 'El consentimiento promocional de una o más fotos ya no está vigente; el borrador no se publicó.' };
      }
    }

    if ((!targetPlatforms || targetPlatforms.length === 0) && targetPost.status === 'Publicado') {
      return { success: true, publishedTo: [], post: targetPost };
    }

    const connections = await readData<SocialConnection[]>(CONNECTIONS_FILE, []);

    const selectedPlatforms: PlatformName[] = targetPlatforms && targetPlatforms.length > 0
      ? targetPlatforms
      : [targetPost.platform as PlatformName];

    // Verificar si hay una pasarela / webhook unificado configurado (Camino B)
    const unifiedConn = connections.find((c) => c.webhookUrl && c.isConnected);
    if (unifiedConn?.webhookUrl) {
      const unifiedRes = await publishToUnifiedGateway({
        webhookUrl: unifiedConn.webhookUrl,
        apiKey: unifiedConn.apiKey,
        post: targetPost,
        targetPlatforms: selectedPlatforms,
      });
      if (unifiedRes.success) {
        const updatedPost: SocialPost = {
          ...targetPost,
          status: 'Publicado',
          publishDate: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          lastError: undefined,
        };
        const saved = await mutarPosteo(postId, (actual) => ({
          ...actual,
          status: 'Publicado',
          publishDate: updatedPost.publishDate,
          updatedAt: updatedPost.updatedAt,
          lastError: undefined,
        }));
        if (!saved) {
          logger.warn('[publicador] el posteo se borró mientras se publicaba', { postId });
        }
        return {
          success: true,
          publishedTo: unifiedRes.publishedTo || selectedPlatforms,
          post: saved ?? updatedPost,
        };
      }
    }

    const publishedTo: string[] = [];
    const enProceso: string[] = [];
    const failedPlatforms: Array<{ platform: string; reason: string }> = [];
    let isOnlyManualNetworks = true;
    // Una red que SI se puede automatizar y falla por falta de configuracion es un
    // FALLO, no un "listo para copiar". Sin esto, un Facebook con la conexion rota
    // quedaba marcado como listo para copiar y el dueño nunca se enteraba de que la
    // conexion estaba caida: creia que solo habia que pegar el texto a mano.
    let huboFalloDeConexion = false;
    let tiktokPublishId: string | undefined;

    for (const plat of selectedPlatforms) {
      const conn = connections.find((c) => c.platform === plat);

      // WhatsApp es por naturaleza canal de estados/chat: queda listo para 1 toque
      if (plat === 'WhatsApp') {
        failedPlatforms.push({
          platform: 'WhatsApp',
          reason: 'Los estados de WhatsApp quedan listos para publicar en 1 toque desde la app.',
        });
        continue;
      }

      if (plat === 'Facebook') {
        if (!conn?.pageId || !conn?.pageAccessToken) {
          failedPlatforms.push({
            platform: 'Facebook',
            reason: 'Falta configurar el Page ID y Access Token de Facebook en Ajustes > Redes Sociales (o usar botón de 1 toque).',
          });
          huboFalloDeConexion = true;
          continue;
        }

        isOnlyManualNetworks = false;
        const fbResult = await publishToFacebookPage({
          pageId: conn.pageId,
          pageAccessToken: conn.pageAccessToken,
          message: targetPost.text,
          imageUrl: targetPost.mediaUrl,
          linkUrl: targetPost.link,
        });

        if (fbResult.success) publishedTo.push('Facebook');
        else failedPlatforms.push({ platform: 'Facebook', reason: fbResult.error || 'Error en Facebook' });

      } else if (plat === 'Instagram') {
        const instagramId = conn?.instagramAccountId || conn?.pageId;
        if (!instagramId || !conn?.pageAccessToken) {
          failedPlatforms.push({
            platform: 'Instagram',
            reason: 'Falta configurar el Instagram Account ID y Access Token en Ajustes > Redes Sociales (o usar botón de 1 toque).',
          });
          huboFalloDeConexion = true;
          continue;
        }

        if (!targetPost.mediaUrl || !targetPost.mediaUrl.startsWith('http')) {
          failedPlatforms.push({
            platform: 'Instagram',
            reason: 'Instagram requiere que el posteo incluya una imagen pública con URL https://.',
          });
          continue;
        }

        isOnlyManualNetworks = false;
        const igResult = await publishToInstagramBusiness({
          instagramAccountId: instagramId,
          pageAccessToken: conn.pageAccessToken,
          caption: targetPost.text,
          imageUrl: targetPost.mediaUrl,
        });

        if (igResult.success) publishedTo.push('Instagram');
        else failedPlatforms.push({ platform: 'Instagram', reason: igResult.error || 'Error en Instagram' });

      } else if (plat === 'TikTok') {
        if (!conn?.accessToken) {
          failedPlatforms.push({
            platform: 'TikTok',
            reason: 'Falta el Access Token de TikTok en Ajustes > Redes Sociales. Podés publicar con el botón de 1 Toque.',
          });
          continue;
        }

        isOnlyManualNetworks = false;
        const ttResult = await publishToTikTok({
          accessToken: conn.accessToken,
          videoUrl: targetPost.mediaUrl,
          title: targetPost.text,
        });

        if (ttResult.success) {
          if (ttResult.status === 'PROCESSING') {
            enProceso.push('TikTok');
            if (ttResult.publishId) {
              tiktokPublishId = ttResult.publishId;
            }
          } else {
            publishedTo.push('TikTok');
            if (ttResult.publishId) {
              tiktokPublishId = ttResult.publishId;
            }
          }
        } else {
          failedPlatforms.push({ platform: 'TikTok', reason: ttResult.error || 'Error en TikTok' });
        }

      } else if (plat === 'YouTube') {
        if (!conn?.accessToken) {
          failedPlatforms.push({
            platform: 'YouTube',
            reason: 'Falta el Access Token de Google/YouTube en Ajustes > Redes Sociales. Podés publicar con el botón de 1 Toque.',
          });
          huboFalloDeConexion = true;
          continue;
        }

        isOnlyManualNetworks = false;
        const ytResult = await publishToYouTube({
          accessToken: conn.accessToken,
          videoUrl: targetPost.mediaUrl || '',
          title: targetPost.text.slice(0, 80),
          description: targetPost.text,
        });

        if (ytResult.success) publishedTo.push('YouTube');
        else failedPlatforms.push({ platform: 'YouTube', reason: ytResult.error || 'Error en YouTube' });

      } else if (plat === 'Google') {
        if (!conn?.accessToken || !conn?.locationId) {
          failedPlatforms.push({
            platform: 'Google',
            reason: 'Falta el Token y Location ID de Google Business en Ajustes > Redes Sociales.',
          });
          huboFalloDeConexion = true;
          continue;
        }

        isOnlyManualNetworks = false;
        const gbResult = await publishToGoogleBusiness({
          accessToken: conn.accessToken,
          accountLocationId: conn.locationId,
          summary: targetPost.text,
          callToActionUrl: targetPost.link,
          imageUrl: targetPost.mediaUrl,
        });

        if (gbResult.success) publishedTo.push('Google');
        else failedPlatforms.push({ platform: 'Google', reason: gbResult.error || 'Error en Google Business' });

      } else if (plat === 'Pinterest') {
        if (!conn?.accessToken || !conn?.boardId || !targetPost.mediaUrl) {
          failedPlatforms.push({
            platform: 'Pinterest',
            reason: 'Falta Token/Board ID o imagen para Pinterest en Ajustes > Redes Sociales.',
          });
          continue;
        }

        isOnlyManualNetworks = false;
        const pinResult = await publishToPinterest({
          accessToken: conn.accessToken,
          boardId: conn.boardId,
          title: targetPost.text.slice(0, 80),
          description: targetPost.text,
          link: targetPost.link,
          imageUrl: targetPost.mediaUrl,
        });

        if (pinResult.success) publishedTo.push('Pinterest');
        else failedPlatforms.push({ platform: 'Pinterest', reason: pinResult.error || 'Error en Pinterest' });

      } else if (plat === 'Threads') {
        if (!conn?.accessToken || !conn?.pageId) {
          failedPlatforms.push({
            platform: 'Threads',
            reason: 'Falta el Token y User ID de Threads en Ajustes > Redes Sociales.',
          });
          continue;
        }

        isOnlyManualNetworks = false;
        const thResult = await publishToThreads({
          accessToken: conn.accessToken,
          threadsUserId: conn.pageId,
          text: targetPost.text,
          imageUrl: targetPost.mediaType === 'image' ? targetPost.mediaUrl : undefined,
          videoUrl: targetPost.mediaType === 'video' ? targetPost.mediaUrl : undefined,
        });

        if (thResult.success) publishedTo.push('Threads');
        else failedPlatforms.push({ platform: 'Threads', reason: thResult.error || 'Error en Threads' });

      } else if (plat === 'X') {
        if (!conn?.accessToken && !conn?.apiKey) {
          failedPlatforms.push({
            platform: 'X',
            reason: 'Falta el Token de X (Twitter) en Ajustes > Redes Sociales. Podés publicar con 1 Toque.',
          });
          continue;
        }

        isOnlyManualNetworks = false;
        const xResult = await publishToX({
          accessToken: conn.accessToken,
          bearerToken: conn.apiKey,
          text: targetPost.text,
        });

        if (xResult.success) publishedTo.push('X');
        else failedPlatforms.push({ platform: 'X', reason: xResult.error || 'Error en X' });

      } else {
        publishedTo.push(plat);
      }
    }

    // Si todas las redes seleccionadas son manuales (TikTok, Threads, X, WhatsApp)
    if (isOnlyManualNetworks && !huboFalloDeConexion && publishedTo.length === 0 && enProceso.length === 0) {
      const manualPost: SocialPost = {
        ...targetPost,
        status: 'Listo para copiar',
        updatedAt: new Date().toISOString(),
      };
      const saved = await mutarPosteo(postId, (actual) => ({
        ...actual,
        status: 'Listo para copiar',
        updatedAt: manualPost.updatedAt,
      }));
      if (!saved) {
        logger.warn('[publicador] el posteo se borró mientras se publicaba', { postId });
      }
      return {
        success: true,
        readyForManualCopy: true,
        post: saved ?? manualPost,
        failedPlatforms,
        publishedTo,
        enProceso,
      };
    }

    // Si fallaron todas las redes automáticas y ninguna quedó en proceso
    if (publishedTo.length === 0 && enProceso.length === 0 && failedPlatforms.length > 0) {
      const errorMsg = failedPlatforms.map((f) => `${f.platform}: ${f.reason}`).join(' | ');
      const failedRetryCount = (targetPost.retryCount || 0) + 1;
      const willMarkFailed = failedRetryCount >= 3;

      const updatedFailedPost: SocialPost = {
        ...targetPost,
        retryCount: failedRetryCount,
        lastError: errorMsg,
        lastAttemptAt: new Date().toISOString(),
        status: willMarkFailed ? 'Falló' : 'Con error',
        updatedAt: new Date().toISOString(),
      };

      const saved = await mutarPosteo(postId, (actual) => ({
        ...actual,
        retryCount: (actual.retryCount || 0) + 1,
        lastError: errorMsg,
        lastAttemptAt: updatedFailedPost.lastAttemptAt,
        status: ((actual.retryCount || 0) + 1) >= 3 ? 'Falló' : 'Con error',
        updatedAt: updatedFailedPost.updatedAt,
      }));
      if (!saved) {
        logger.warn('[publicador] el posteo se borró mientras se publicaba', { postId });
      }

      return {
        success: false,
        error: `No se pudo publicar en las redes seleccionadas: ${errorMsg}`,
        failedPlatforms,
        publishedTo,
        enProceso,
        post: saved ?? updatedFailedPost,
      };
    }

    // Si ninguna red logró publicarse definitivamente pero al menos una quedó en proceso (ej. TikTok PROCESSING)
    // El post NO pasa a "Publicado": queda como está y se guarda el publishId
    if (publishedTo.length === 0 && enProceso.length > 0) {
      const updatedProcessingPost: SocialPost = {
        ...targetPost,
        ...(tiktokPublishId ? { publishId: tiktokPublishId } : {}),
        updatedAt: new Date().toISOString(),
      };

      const saved = await mutarPosteo(postId, (actual) => ({
        ...actual,
        ...(tiktokPublishId ? { publishId: tiktokPublishId } : {}),
        updatedAt: updatedProcessingPost.updatedAt,
      }));
      if (!saved) {
        logger.warn('[publicador] el posteo se borró mientras se publicaba', { postId });
      }

      return {
        success: true,
        publishedTo,
        enProceso,
        failedPlatforms,
        post: saved ?? updatedProcessingPost,
      };
    }

    // Actualizar estado a Publicado solo si se logró publicar al menos en una red
    const updatedPost: SocialPost = {
      ...targetPost,
      status: 'Publicado',
      publishDate: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastError: undefined,
      ...(tiktokPublishId ? { publishId: tiktokPublishId } : {}),
    };

    const saved = await mutarPosteo(postId, (actual) => ({
      ...actual,
      status: 'Publicado',
      publishDate: updatedPost.publishDate,
      updatedAt: updatedPost.updatedAt,
      lastError: undefined,
      ...(tiktokPublishId ? { publishId: tiktokPublishId } : {}),
    }));
    if (!saved) {
      logger.warn('[publicador] el posteo se borró mientras se publicaba', { postId });
      return {
        success: true,
        publishedTo,
        enProceso,
        failedPlatforms,
      };
    }

    return {
      success: true,
      publishedTo,
      enProceso,
      failedPlatforms,
      post: saved,
    };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al procesar la publicación.' };
  }
}


export interface CronPublicarResult {
  ok: boolean;
  totalPendientes: number;
  procesados: number;
  publicados: string[];
  listosParaCopiar: string[];
  fallados: Array<{ id: string; error: string }>;
  omitidosPorTope: number;
}

/**
 * Función principal que procesa la cola de posteos programados.
 * Es exportada para permitir pruebas unitarias directas sin depender de HTTP.
 *
 * Reglas de negocio:
 * 1. Solo procesa posteos con status 'Programado' cuya publishDate ya haya pasado (<= ahora).
 * 2. Tope de 3 por corrida: si el servidor estuvo caído, no vacía la cola de golpe para no saturar las redes.
 * 3. Máximo 3 intentos por posteo; si falla 3 veces queda marcado como 'Falló'.
 * 4. Las redes manuales (TikTok, Threads, X, WhatsApp) se marcan como 'Listo para copiar'.
 */
const AJUSTES_PRESENCIA_FILE = 'presencia-digital-ajustes.json';

export interface AjustesPublicarSolo {
  activo: boolean;
  publicarSolo?: boolean;
  anuncioAppCreado?: boolean;
  actualizadoAt?: string;
}

export async function getAjustesPublicarSolo(): Promise<AjustesPublicarSolo> {
  const guardados = await readData<AjustesPublicarSolo>(AJUSTES_PRESENCIA_FILE, { activo: true });
  const activo = guardados?.activo !== undefined
    ? Boolean(guardados.activo)
    : (guardados?.publicarSolo !== undefined ? Boolean(guardados.publicarSolo) : true);
  return {
    ...guardados,
    activo,
    publicarSolo: activo,
  };
}

export async function setAjustesPublicarSolo(activo: boolean): Promise<AjustesPublicarSolo> {
  const actuales = await getAjustesPublicarSolo();
  const nuevos: AjustesPublicarSolo = {
    ...actuales,
    activo,
    publicarSolo: activo,
    actualizadoAt: new Date().toISOString(),
  };
  await writeData(AJUSTES_PRESENCIA_FILE, nuevos);
  return nuevos;
}

export async function validarPermisoPromocionalPosteo(post: SocialPost): Promise<boolean> {
  // Si no tiene foto -> devuelve true (puede publicarse)
  if (!post.mediaUrl) return true;

  // Si tiene foto y fiesta -> sólo si está en fotosPromocionalesDeFiesta
  if (post.eventId) {
    if (typeof fotosPromocionalesDeFiesta !== 'function') {
      return false;
    }
    const fotos = await fotosPromocionalesDeFiesta(post.eventId).catch(() => []);
    if (!fotos || fotos.length === 0) {
      return false;
    }
    const encontrada = fotos.some((f) => f.url === post.mediaUrl || f.id === post.mediaUrl);
    return encontrada;
  }

  // Si tiene foto y NO tiene fiesta -> sólo si la foto está en la galería propia de AK marcada para promoción
  try {
    const [galeriaData, catalogoData] = await Promise.all([
      readData<any>('galeria-publica.json', { fotos: [] }),
      readData<any>('catalogo-fotos.json', []),
    ]);
    if (esLecturaFallida(galeriaData) || esLecturaFallida(catalogoData)) {
      return false;
    }
    const items: any[] = [
      ...(Array.isArray(galeriaData) ? galeriaData : (galeriaData?.fotos || [])),
      ...(Array.isArray(catalogoData) ? catalogoData : (catalogoData?.fotos || [])),
    ];
    const item = items.find((i: any) => i && (i.url === post.mediaUrl || i.id === post.mediaUrl));
    if (
      item &&
      (Boolean(item.esPromocional) ||
        Boolean(item.esPublica) ||
        item.categoria === 'promocion' ||
        item.categoria?.toLowerCase?.() === 'promocion')
    ) {
      return true;
    }
  } catch {
    return false;
  }

  // En cualquier otro caso devuelve false
  return false;
}

export async function enviarPreviewBorradorAlDuenio(post: SocialPost): Promise<boolean> {
  try {
    const postNormalizado = normalizarEnlacesBlogPost(post);
    const settings = await readData<any>('asistente-settings.json', {});
    const numeroDuenio = (!esLecturaFallida(settings) && (settings?.numeroDuenio || '').replace(/\D/g, '')) || AK_WHATSAPP_NUMBER;
    const apiToken = process.env.META_WHATSAPP_TOKEN || process.env.WHATSAPP_API_TOKEN || '';
    const phoneNumberId = process.env.META_WHATSAPP_PHONE_ID || process.env.WHATSAPP_PHONE_NUMBER_ID || '';

    if (!apiToken || !phoneNumberId) return false;

    const textoPost = postNormalizado.text ? postNormalizado.text.slice(0, 300) : 'Sin texto';
    const mediaInfo = postNormalizado.mediaUrl ? `\n📸 *Foto:* ${postNormalizado.mediaUrl}` : '';
    const mensaje = `📱 *Nuevo borrador para redes (${postNormalizado.platform})*\n\n` +
      `"${textoPost}"${mediaInfo}\n\n` +
      `⏳ *Publicar solo:* se programará automáticamente en 12 horas salvo que lo descartes o marques "No publicar" en la app.`;

    const res = await sendMetaWhatsAppMessage({
      to: numeroDuenio,
      text: mensaje,
      apiToken,
      phoneNumberId,
    });
    return res.success;
  } catch {
    return false;
  }
}

function getUruguayDateString(date: Date): string {
  const parts = getUruguayParts(date);
  const m = String(parts.month).padStart(2, '0');
  const d = String(parts.day).padStart(2, '0');
  return `${parts.year}-${m}-${d}`;
}

export function calcularFechaProximaPublicacionSinSaturar(
  posts: SocialPost[],
  platform: SocialPlatform,
  ahora: Date = new Date(),
): string {
  const mejorH = mejorHorario(posts, platform);
  const fechaPropuesta = calcularProximaFechaMejorHorario(mejorH, ahora);

  // Ritmo: máximo 1 publicación por día por red.
  const postsDeRed = posts.filter((p) =>
    p.platform === platform &&
    (p.status === 'Programado' || p.status === 'Publicado') &&
    p.publishDate
  );

  const diasOcupados = new Set(
    postsDeRed.map((p) => getUruguayDateString(new Date(p.publishDate)))
  );

  let targetDate = new Date(fechaPropuesta);
  while (diasOcupados.has(getUruguayDateString(targetDate))) {
    targetDate = new Date(targetDate.getTime() + 24 * 60 * 60 * 1000);
  }

  return targetDate.toISOString();
}

const REDES_QUE_REQUIEREN_MEDIA = new Set<string>(['Instagram', 'TikTok', 'YouTube', 'Pinterest']);

/**
 * Un guion sin video o un borrador para red visual sin URL de imagen/video pública
 * no puede pasar a "Programado" ni entrar en la cola automática (traba el tope por corrida).
 */
export function esBorradorSinMediaRequerida(post: SocialPost): boolean {
  const tieneMediaPublica = Boolean(post.mediaUrl && String(post.mediaUrl).trim().startsWith('http'));
  if ((post.sourceId?.endsWith('-video-guion') || post.id?.endsWith('-video-guion')) && !tieneMediaPublica) {
    return true;
  }
  if (post.id === 'anuncio-app-play-store' && !tieneMediaPublica) {
    return true;
  }
  if (REDES_QUE_REQUIEREN_MEDIA.has(String(post.platform || '')) && !tieneMediaPublica) {
    return true;
  }
  return false;
}

export interface ProcesarBorradoresResult {
  activo: boolean;
  promocionados: string[];
  esperando: string[];
  descartados: string[];
  rechazadosPorPermiso: string[];
}

/**
 * Procesa borradores bajo la regla "Publicar solo" (Orden 282, Bloque 4):
 * - Interruptor "Publicar solo" activo por defecto.
 * - Espera 12 horas desde la creación del borrador (enviando preview al dueño por WhatsApp).
 * - Si no fue marcado como 'No publicar' (descartado/cancelado) en 12h, pasa a 'Programado' en el mejor horario.
 * - Valida permiso promocional en fotos (fotosPromocionalesDeFiesta).
 * - Ritmo: máximo 1 publicación por día por red.
 */
export async function procesarBorradoresPublicarSolo(
  ahora: Date = new Date(),
): Promise<ProcesarBorradoresResult> {
  const ajustes = await getAjustesPublicarSolo();
  const resultado: ProcesarBorradoresResult = {
    activo: ajustes.activo,
    promocionados: [],
    esperando: [],
    descartados: [],
    rechazadosPorPermiso: [],
  };

  if (!ajustes.activo) {
    return resultado;
  }

  const posts = await readData<SocialPost[]>(POSTS_FILE, []);
  const ahoraTime = ahora.getTime();
  const doceHorasMs = 12 * 60 * 60 * 1000;
  const cambiosPorId = new Map<string, Partial<SocialPost>>();

  for (let i = 0; i < posts.length; i++) {
    const post = posts[i];
    const statusNorm = String(post.status || '').toLowerCase().trim();

    // Si fue marcado como "No publicar" (descartado o cancelado)
    const esNoPublicar =
      ['descartado', 'cancelado', 'no publicar'].includes(statusNorm) ||
      (post as { noPublicar?: boolean }).noPublicar === true ||
      (post as { descartado?: boolean }).descartado === true;

    if (esNoPublicar) {
      resultado.descartados.push(post.id);
      continue;
    }

    if (statusNorm === 'programado' && esBorradorSinMediaRequerida(post)) {
      const updatedAt = ahora.toISOString();
      post.status = 'Borrador';
      post.updatedAt = updatedAt;
      resultado.descartados.push(post.id);
      cambiosPorId.set(post.id, { status: 'Borrador', updatedAt });
      continue;
    }

    if (statusNorm !== 'borrador') {
      continue;
    }

    if (esBorradorSinMediaRequerida(post)) {
      resultado.descartados.push(post.id);
      continue;
    }

    if (!(post as any).previewEnviadaAlDuenioAt) {
      const enviado = await enviarPreviewBorradorAlDuenio(post).catch(() => false);
      if (enviado) {
        const previewAt = ahora.toISOString();
        (post as any).previewEnviadaAlDuenioAt = previewAt;
        cambiosPorId.set(post.id, { previewEnviadaAlDuenioAt: previewAt } as Partial<SocialPost>);
      }
      resultado.esperando.push(post.id);
      continue;
    }

    const avisoTime = new Date((post as any).previewEnviadaAlDuenioAt).getTime();
    const edadMs = Number.isNaN(avisoTime) ? 0 : (ahoraTime - avisoTime);

    // Si tiene menos de 12 horas desde que salio el aviso al dueño, sigue en borrador
    if (edadMs < doceHorasMs) {
      resultado.esperando.push(post.id);
      continue;
    }

    // Tiene 12 horas o más: validar permisos de fotos
    const tienePermiso = await validarPermisoPromocionalPosteo(post);
    if (!tienePermiso) {
      resultado.rechazadosPorPermiso.push(post.id);
      continue;
    }

    // Pasa a estado Programado en el mejor horario respetando ritmo máximo 1 por día
    const fechaProgramada = calcularFechaProximaPublicacionSinSaturar(posts, post.platform, ahora);
    const updatedAt = ahora.toISOString();
    post.status = 'Programado';
    post.publishDate = fechaProgramada;
    post.updatedAt = updatedAt;
    resultado.promocionados.push(post.id);
    cambiosPorId.set(post.id, { status: 'Programado', publishDate: fechaProgramada, updatedAt });
  }

  // Cada posteo se actualiza dentro de su turno releyendo el estado fresco: si alguien tocó
  // "No publicar" mientras corría la revisión, NO se vuelve a pasar a Programado ni se pisa.
  for (const [postId, patch] of cambiosPorId.entries()) {
    await mutarPosteo(postId, (actual) => {
      const actualStatus = String(actual.status || '').toLowerCase().trim();
      const marcadoNoPublicar =
        ['descartado', 'cancelado', 'no publicar'].includes(actualStatus) ||
        (actual as { noPublicar?: boolean }).noPublicar === true ||
        (actual as { descartado?: boolean }).descartado === true;
      if (marcadoNoPublicar) {
        return actual;
      }
      if (patch.status === 'Programado' && actualStatus !== 'borrador') {
        return actual;
      }
      return { ...actual, ...patch };
    });
  }

  return resultado;
}

export async function procesarPosteosProgramados(
  maxPorCorrida = MAX_POR_CORRIDA_DEFAULT,
  ahora = new Date()
): Promise<CronPublicarResult> {
  // Procesar borradores elegibles para "Publicar solo"
  await procesarBorradoresPublicarSolo(ahora).catch(() => null);
  const posts = await readData<SocialPost[]>(POSTS_FILE, []);
  const ahoraTime = ahora.getTime();

  // Filtrar posteos programados cuya fecha ya venció
  const programadosVencidos = posts.filter((p) => {
    if (p.status !== 'Programado') return false;
    if (esBorradorSinMediaRequerida(p)) return false;
    // Con publishId ya está en TikTok procesándose: volver a mandarlo lo duplicaría.
    if (p.publishId) return false;
    if (!p.publishDate) return false;
    const pubTime = new Date(p.publishDate).getTime();
    return !Number.isNaN(pubTime) && pubTime <= ahoraTime;
  });

  // Ordenar los más viejos primero para respetar el orden cronológico
  programadosVencidos.sort(
    (a, b) => new Date(a.publishDate).getTime() - new Date(b.publishDate).getTime()
  );

  const aProcesar = programadosVencidos.slice(0, maxPorCorrida);
  const omitidosPorTope = Math.max(0, programadosVencidos.length - maxPorCorrida);

  const publicados: string[] = [];
  const listosParaCopiar: string[] = [];
  const fallados: Array<{ id: string; error: string }> = [];

  for (const post of aProcesar) {
    const requierePermiso = Boolean(post.eventId) || (!post.isGeneralCampaign && post.mediaType !== 'video');
    const tienePermiso = requierePermiso ? await validarPermisoPromocionalPosteo(post) : true;
    if (!tienePermiso) {
      await mutarPosteo(post.id, (actual) => ({
        ...actual,
        status: 'Rechazado por permiso' as any,
        lastError: 'Permiso promocional retirado o no autorizado.',
        updatedAt: ahora.toISOString(),
      })).catch(() => null);
      try {
        const { createNotification } = await import('@/lib/notifications/create-notification');
        // no-mira-el-resultado: aviso interno al panel; lo importante ya quedó guardado o registrado.
        await createNotification({
          titulo: 'Publicación frenada: foto sin permiso promocional',
          mensaje: `El posteo "${(post.text || post.id).slice(0, 60)}" no salió porque la foto no tiene permiso promocional vigente.`,
          tipo: 'alerta',
          href: '/empresa/redes-sociales',
        });
      } catch {}
      fallados.push({
        id: post.id,
        error: 'Rechazado por permiso: la foto ya no tiene consentimiento promocional vigente.',
      });
      continue;
    }

    // Se RECLAMA el posteo antes de publicar (escritura atómica). Dos corridas a la vez
    // (despertador y visita) leían "Programado" las dos y publicaban lo mismo dos veces.
    const ganado = await reclamarPosteo(post.id, ahora);
    if (!ganado) continue;

    let res: PublicarResultado;
    try {
      res = await publishPostInternal(post.id, undefined, { yaReclamado: true });
    } finally {
      await soltarReclamo(post.id);
    }

    if (res.success) {
      if (res.readyForManualCopy) {
        listosParaCopiar.push(post.id);
      } else if (res.publishedTo && res.publishedTo.length > 0) {
        publicados.push(post.id);
      }
    } else {
      fallados.push({
        id: post.id,
        error: res.error || 'Error al procesar la publicación programada',
      });
    }
  }

    return {
    ok: fallados.length === 0,
    totalPendientes: programadosVencidos.length,
    procesados: aProcesar.length,
    publicados,
    listosParaCopiar,
    fallados,
    omitidosPorTope,
  };
}

/**
 * Devuelve las publicaciones que mejor anduvieron (top 5 con más de 60 días)
 * y que no hayan sido recicladas en los últimos 90 días.
 */
export function obtenerSugerenciasReciclado(
  posts: SocialPost[],
  ahora: Date = new Date(),
): SocialPost[] {
  if (!posts || !Array.isArray(posts)) return [];

  const ahoraTime = ahora.getTime();
  const sesentaDiasMs = 60 * 24 * 60 * 60 * 1000;
  const noventaDiasMs = 90 * 24 * 60 * 60 * 1000;

  // Registrar publicaciones recicladas en los últimos 90 días
  const recicladasRecientes = new Set<string>();
  for (const p of posts) {
    if (p.recicladoDe) {
      const fechaReciclado = new Date(p.createdAt || p.publishDate).getTime();
      if (!Number.isNaN(fechaReciclado) && ahoraTime - fechaReciclado < noventaDiasMs) {
        recicladasRecientes.add(p.recicladoDe);
      }
    }
  }

  // Filtrar publicaciones elegibles
  const candidatas = posts.filter((p) => {
    // Si ya fue reciclada recientemente, no se sugiere
    if (recicladasRecientes.has(p.id)) return false;

    // Solo publicaciones con fecha válida y de más de 60 días de antigüedad
    const fechaPub = new Date(p.publishDate).getTime();
    if (Number.isNaN(fechaPub) || ahoraTime - fechaPub < sesentaDiasMs) return false;

    // Con interacción positiva
    const interacciones = p.performance?.interactions ?? p.performance?.likes ?? 0;
    return interacciones > 0;
  });

  // Ordenar de mayor a menor interacción
  candidatas.sort((a, b) => {
    const valA = a.performance?.interactions ?? a.performance?.likes ?? 0;
    const valB = b.performance?.interactions ?? b.performance?.likes ?? 0;
    return valB - valA;
  });

  return candidatas.slice(0, 5);
}

/**
 * Calcula la próxima fecha para publicar según el mejor horario o mañana a las 20hs.
 */
export function calcularProximaFechaMejorHorario(
  resultado: ResultadoMejorHorario | null,
  ahora: Date = new Date(),
): string {
  if (!resultado || typeof resultado.diaNumero !== 'number') {
    // Mañana a las 20hs de Uruguay (UTC-3 => 23hs UTC)
    const manana = new Date(ahora.getTime() + 24 * 60 * 60 * 1000);
    const { year, month, day } = getUruguayParts(manana);
    return new Date(Date.UTC(year, month - 1, day, 23, 0, 0)).toISOString();
  }

  const { year, month, day, hour } = getUruguayParts(ahora);
  const diaHoy = new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
  let diasDiferencia = (resultado.diaNumero - diaHoy + 7) % 7;

  if (diasDiferencia === 0 && hour >= resultado.hora) {
    diasDiferencia = 7;
  } else if (diasDiferencia === 0 && hour < resultado.hora) {
    // Es hoy mismo más tarde
    diasDiferencia = 0;
  }

  // Uruguay es UTC-3 todo el año: sumar 3 sin `% 24` para que las 21-23 hs UY
  // pasen al día UTC siguiente en lugar de agendarse 24 horas antes.
  return new Date(Date.UTC(year, month - 1, day + diasDiferencia, resultado.hora + 3, 0, 0)).toISOString();
}

/**
 * Recicla una publicación anterior exitosa:
 * Crea un post nuevo copiando text, mediaUrl, mediaType, platform con status 'Programado',
 * recicladoDe: originalId, y publishDate en el próximo mejor horario (o mañana a las 20hs).
 */
export async function reciclarPublicacion(
  postId: string,
  ahora: Date = new Date(),
): Promise<SocialPost> {
  const posts = await readData<SocialPost[]>(POSTS_FILE, []);
  const original = posts.find((p) => p.id === postId);

  if (!original) {
    throw new Error(`Publicación original ${postId} no encontrada.`);
  }

  const originalNormalizado = normalizarEnlacesBlogPost(original);
  const mejorH = mejorHorario(posts, originalNormalizado.platform);
  const proximaFecha = calcularProximaFechaMejorHorario(mejorH, ahora);
  const ahoraIso = ahora.toISOString();

  const nueva: SocialPost = {
    id: `post-reciclado-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    platform: originalNormalizado.platform,
    isGeneralCampaign: originalNormalizado.isGeneralCampaign,
    eventId: originalNormalizado.eventId,
    eventName: originalNormalizado.eventName,
    publishDate: proximaFecha,
    text: originalNormalizado.text,
    link: originalNormalizado.link,
    mediaUrl: originalNormalizado.mediaUrl,
    mediaType: originalNormalizado.mediaType,
    status: 'Programado',
    recicladoDe: originalNormalizado.id,
    createdAt: ahoraIso,
    updatedAt: ahoraIso,
  };

  const sinBase = process.env.AK_USE_LOCAL_JSON_ONLY === 'true';
  if (!sinBase) {
    try {
      await createDataItem<SocialPost>(POSTS_FILE, 'social_posts', nueva.id, nueva);
      return nueva;
    } catch (err: any) {
      if (
        !err?.message?.includes('modo local de pruebas') &&
        !err?.message?.includes('Firestore no esta disponible')
      ) {
        throw err;
      }
    }
  }

  posts.push(nueva);
  await writeData(POSTS_FILE, posts);

  return nueva;
}

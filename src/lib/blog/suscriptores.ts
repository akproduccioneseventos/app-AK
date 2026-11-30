import 'server-only';

import { randomUUID } from 'crypto';
import { readData, writeData } from '@/lib/data-service';
import { mutateGenericJsonArray, mutarDocumentoConTransaccion } from '@/lib/generic-json-store';
import { upsertPublicCommercialLead } from '@/lib/crm/public-lead-persistence';
import { getBlogPosts } from '@/app/actions/blog';
import { ensureFreshGoogleAccount, sendGoogleGmailMessage } from '@/lib/google-workspace';
import type { GoogleWorkspaceAccount } from '@/types/google-workspace';

export const SUSCRIPTORES_FILE = 'suscriptores-blog.json';
export const AJUSTES_ENVIOS_BLOG_FILE = 'blog-envios-settings.json';
export const TOPE_ENVIOS_SEMANA_POR_PERSONA = 2;

const SIETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;
const TREINTA_DIAS_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SuscriptorBlog {
  id: string;
  email: string;
  nombre?: string;
  activo: boolean;
  consentimiento: boolean;
  fechaConsentimiento: string;
  tokenBaja: string;
  notasEnviadas: string[];
  ultimoEnvioAt?: string;
  fechaBaja?: string;
  enviosRecientes?: string[];
  ultimoMensualAt?: string;
  bienvenidaEnviadaAt?: string;
}

export interface AjustesEnviosBlog {
  enviosAutomaticosActivos: boolean;
  topeDiario: number;
}

export interface ResultadoRegistroSuscriptor {
  success: boolean;
  message: string;
}

export interface ResultadoBajaSuscriptor {
  success: boolean;
  message: string;
  yaEstabaDeBaja?: boolean;
}

function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function isValidBlogEmail(email: string): boolean {
  const clean = normalizeEmail(email);
  return clean.length > 0 && clean.length <= 254 && EMAIL_REGEX.test(clean);
}

export async function getAjustesEnviosBlog(): Promise<AjustesEnviosBlog> {
  const ajustes = await readData<AjustesEnviosBlog>(AJUSTES_ENVIOS_BLOG_FILE, {
    enviosAutomaticosActivos: true,
    topeDiario: 40,
  });
  return {
    enviosAutomaticosActivos: ajustes?.enviosAutomaticosActivos !== false,
    topeDiario: Number(ajustes?.topeDiario) || 40,
  };
}

export async function guardarAjustesEnviosBlog(input: {
  enviosAutomaticosActivos: boolean;
  topeDiario: number;
}): Promise<{ success: boolean }> {
  const data: AjustesEnviosBlog = {
    enviosAutomaticosActivos: Boolean(input?.enviosAutomaticosActivos),
    topeDiario: Math.max(1, Number(input?.topeDiario) || 40),
  };
  await writeData(AJUSTES_ENVIOS_BLOG_FILE, data);
  return { success: true };
}

export function contarEnviosUltimaSemana(
  suscriptor: SuscriptorBlog,
  ahoraMs = Date.now(),
): number {
  const corte = ahoraMs - SIETE_DIAS_MS;
  if (Array.isArray(suscriptor.enviosRecientes) && suscriptor.enviosRecientes.length > 0) {
    return suscriptor.enviosRecientes.filter((fecha) => {
      const ts = new Date(fecha).getTime();
      return !Number.isNaN(ts) && ts >= corte;
    }).length;
  }
  if (suscriptor.ultimoEnvioAt) {
    const ts = new Date(suscriptor.ultimoEnvioAt).getTime();
    if (!Number.isNaN(ts) && ts >= corte) return 1;
  }
  return 0;
}

export function alcanzoTopeSemanal(
  suscriptor: SuscriptorBlog,
  ahoraMs = Date.now(),
): boolean {
  return contarEnviosUltimaSemana(suscriptor, ahoraMs) >= TOPE_ENVIOS_SEMANA_POR_PERSONA;
}

export async function registrarSuscriptorBlog({
  email,
  consentimiento,
  nombre,
}: {
  email: string;
  consentimiento: boolean;
  nombre?: string;
}): Promise<ResultadoRegistroSuscriptor> {
  if (!consentimiento) {
    return {
      success: false,
      message: 'Tenés que aceptar recibir los consejos por mail para suscribirte.',
    };
  }

  const cleanEmail = normalizeEmail(email);
  if (!isValidBlogEmail(cleanEmail)) {
    return {
      success: false,
      message: 'Ingresá un mail válido para suscribirte.',
    };
  }

  const ahora = new Date().toISOString();
  const cleanNombre = nombre?.trim() ? nombre.trim().slice(0, 120) : undefined;
  let esNuevoParaBienvenida = false;
  let tokenBajaAsignado = '';

  try {
    await mutateGenericJsonArray<SuscriptorBlog>(SUSCRIPTORES_FILE, (actual) => {
      const lista = Array.isArray(actual) ? [...actual] : [];
      const idx = lista.findIndex((s) => normalizeEmail(s.email) === cleanEmail);

      if (idx >= 0) {
        const existente = lista[idx];
        const nuevoToken = existente.tokenBaja || randomUUID();
        tokenBajaAsignado = nuevoToken;
        esNuevoParaBienvenida = !existente.bienvenidaEnviadaAt;

        const actualizado: SuscriptorBlog = {
          ...existente,
          email: cleanEmail,
          ...(cleanNombre ? { nombre: cleanNombre } : {}),
          activo: true,
          consentimiento: true,
          fechaConsentimiento: ahora,
          tokenBaja: nuevoToken,
          notasEnviadas: Array.isArray(existente.notasEnviadas) ? existente.notasEnviadas : [],
        };
        delete actualizado.fechaBaja;
        lista[idx] = actualizado;
        return lista;
      }

      const nuevoToken = randomUUID();
      tokenBajaAsignado = nuevoToken;
      esNuevoParaBienvenida = true;

      lista.push({
        id: randomUUID(),
        email: cleanEmail,
        ...(cleanNombre ? { nombre: cleanNombre } : {}),
        activo: true,
        consentimiento: true,
        fechaConsentimiento: ahora,
        tokenBaja: nuevoToken,
        notasEnviadas: [],
      });
      return lista;
    });
  } catch {
    return {
      success: false,
      message: 'No pudimos guardar tu suscripción en este momento. Probá de nuevo en unos minutos.',
    };
  }

  // Registro interno opcional en el CRM propio
  try {
    const nombreDelCorreo = cleanEmail.split('@')[0].replace(/[._-]+/g, ' ').trim();
    const nombreLead = (
      cleanNombre || (nombreDelCorreo.length >= 3 ? nombreDelCorreo : `Suscriptor ${cleanEmail}`)
    ).slice(0, 120);

    await upsertPublicCommercialLead({
      name: nombreLead,
      phone: '',
      email: cleanEmail,
      permitirSinTelefono: true,
      claveSinTelefono: `blog-suscripcion:${cleanEmail}`,
      notes: 'Suscripción al blog con consentimiento.',
      marketingConsent: true,
      marketingConsentSource: 'blog-suscripcion',
      acquisition: { source: 'web-blog' } as never,
    });
  } catch {
    // Si falla la ficha interna, la suscripción al blog ya quedó guardada
  }

  // Envío automático de mail de bienvenida (sin romper si falla o Gmail no está conectado)
  if (esNuevoParaBienvenida) {
    try {
      const ajustes = await getAjustesEnviosBlog();
      if (ajustes.enviosAutomaticosActivos) {
        const accounts = await readData<GoogleWorkspaceAccount[]>('_google-workspace-accounts.json', []);
        const companyAccount = Array.isArray(accounts)
          ? accounts.find((a) => a.kind === 'company')
          : undefined;
        const freshCompany = companyAccount
          ? await ensureFreshGoogleAccount(companyAccount).catch(() => null)
          : null;

        if (freshCompany && freshCompany.status === 'connected' && freshCompany.accessToken) {
          const bajaUrl = `https://akproducciones.uy/api/suscribirse/baja?token=${encodeURIComponent(tokenBajaAsignado)}`;
          const nombreSaluto = cleanNombre ? `, ${cleanNombre}` : '';
          const subject = '¡Bienvenido/a a los consejos de AK Producciones!';
          const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #0f172a; line-height: 1.6; background-color: #ffffff;">
              <p style="font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #b91c1c; margin: 0 0 8px 0;">
                AK Producciones · Salto, Uruguay
              </p>
              <h1 style="font-size: 24px; line-height: 1.3; margin: 0 0 14px 0; color: #0f172a;">
                ¡Hola${nombreSaluto}! Qué alegría tenerte por acá
              </h1>
              <p style="font-size: 15px; color: #334155; margin: 0 0 16px 0;">
                Te damos la bienvenida a nuestra comunidad. A partir de ahora vas a recibir nuestros mejores consejos, ideas y novedades para organizar eventos inolvidables sin estrés.
              </p>
              <div style="margin: 24px 0;">
                <a href="https://akproducciones.uy/blog" style="display: inline-block; background-color: #b91c1c; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 22px; border-radius: 6px;">
                  Visitar el Blog
                </a>
              </div>
              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 28px 0 16px 0;" />
              <p style="font-size: 12px; color: #64748b; margin: 0 0 6px 0;">
                Recibís este mail porque te suscribiste en nuestra web.
              </p>
              <p style="font-size: 12px; color: #64748b; margin: 0;">
                ¿No querés recibir más mails? <a href="${bajaUrl}" style="color: #475569; text-decoration: underline;">Date de baja con un clic acá</a>.
              </p>
            </div>
          `;

          await sendGoogleGmailMessage(freshCompany, cleanEmail, subject, html);

          // Marcar bienvenida enviada atómicamente
          const ahoraIso = new Date().toISOString();
          await mutateGenericJsonArray<SuscriptorBlog>(SUSCRIPTORES_FILE, (actual) => {
            const lista = Array.isArray(actual) ? [...actual] : [];
            const idx = lista.findIndex((s) => normalizeEmail(s.email) === cleanEmail);
            if (idx >= 0) {
              lista[idx] = { ...lista[idx], bienvenidaEnviadaAt: ahoraIso };
            }
            return lista;
          // no pasa nada si falla: la bienvenida ya salió; la marca sólo evita repetirla.
          }).catch(() => {});
        }
      }
    } catch {
      // Nunca rompe la suscripción si falla el correo de bienvenida
    }
  }

  return {
    success: true,
    message: '¡Listo! Quedaste suscripto a los consejos de AK Producciones.',
  };
}

export async function darDeBajaSuscriptor(token: string): Promise<ResultadoBajaSuscriptor> {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    return {
      success: false,
      message: 'El enlace de baja no es válido o está incompleto.',
    };
  }

  let encontrado = false;
  let yaEstabaDeBaja = false;

  try {
    await mutateGenericJsonArray<SuscriptorBlog>(SUSCRIPTORES_FILE, (actual) => {
      const lista = Array.isArray(actual) ? [...actual] : [];
      const idx = lista.findIndex((s) => s.tokenBaja === cleanToken);
      if (idx < 0) return null;

      encontrado = true;
      const existente = lista[idx];
      if (!existente.activo) {
        yaEstabaDeBaja = true;
        return null;
      }

      lista[idx] = {
        ...existente,
        activo: false,
        fechaBaja: new Date().toISOString(),
      };
      return lista;
    });
  } catch {
    return {
      success: false,
      message: 'No pudimos procesar tu baja en este momento. Probá de nuevo en unos minutos.',
    };
  }

  if (!encontrado) {
    return {
      success: false,
      message: 'No encontramos esa suscripción o el enlace ya no corresponde.',
    };
  }

  if (yaEstabaDeBaja) {
    return {
      success: true,
      yaEstabaDeBaja: true,
      message: 'Tu suscripción ya estaba dada de baja. No vas a recibir más mails.',
    };
  }

  return {
    success: true,
    message: 'Te dimos de baja correctamente. No vas a recibir más consejos por mail.',
  };
}

export async function listarSuscriptoresActivos(): Promise<SuscriptorBlog[]> {
  const lista = await readData<SuscriptorBlog[]>(SUSCRIPTORES_FILE, []);
  if (!Array.isArray(lista)) return [];
  return lista.filter((s) => Boolean(s && s.activo && s.consentimiento && isValidBlogEmail(s.email)));
}

export async function marcarNotaEnviadaASuscriptor(email: string, slug: string): Promise<void> {
  const cleanEmail = normalizeEmail(email);
  const cleanSlug = String(slug || '').trim();
  if (!cleanEmail || !cleanSlug) return;

  const ahora = new Date().toISOString();
  const corte = Date.now() - SIETE_DIAS_MS;

  await mutateGenericJsonArray<SuscriptorBlog>(SUSCRIPTORES_FILE, (actual) => {
    const lista = Array.isArray(actual) ? [...actual] : [];
    const idx = lista.findIndex((s) => normalizeEmail(s.email) === cleanEmail);
    if (idx < 0) return null;

    const existente = lista[idx];
    const notasPrevias = Array.isArray(existente.notasEnviadas) ? existente.notasEnviadas : [];
    const notasEnviadas = notasPrevias.includes(cleanSlug)
      ? notasPrevias
      : [...notasPrevias, cleanSlug];

    const enviosPrevios = Array.isArray(existente.enviosRecientes) ? existente.enviosRecientes : [];
    const enviosVigentes = enviosPrevios.filter((fecha) => {
      const ts = new Date(fecha).getTime();
      return !Number.isNaN(ts) && ts >= corte;
    });

    lista[idx] = {
      ...existente,
      notasEnviadas,
      ultimoEnvioAt: ahora,
      enviosRecientes: [...enviosVigentes, ahora],
    };
    return lista;
  });
}

/**
 * Función exportada para enviar el resumen mensual del blog a los suscriptores activos.
 * Valida 30 días desde la fecha base (ultimoMensualAt || fechaConsentimiento),
 * deduplica posts nuevos, respeta el tope diario de envíos, y marca ultimoMensualAt atómicamente.
 */
export async function enviarResumenMensualBlogASuscriptores(): Promise<{
  success: boolean;
  enviados: number;
  omitidos: number;
  fallidos: number;
}> {
  const ajustes = await getAjustesEnviosBlog();
  if (!ajustes.enviosAutomaticosActivos) {
    return { success: true, enviados: 0, omitidos: 0, fallidos: 0 };
  }

  const activos = await listarSuscriptoresActivos();
  if (activos.length === 0) {
    return { success: true, enviados: 0, omitidos: 0, fallidos: 0 };
  }

  const accounts = await readData<GoogleWorkspaceAccount[]>('_google-workspace-accounts.json', []);
  const companyAccount = Array.isArray(accounts)
    ? accounts.find((a) => a.kind === 'company')
    : undefined;
  const freshCompany = companyAccount
    ? await ensureFreshGoogleAccount(companyAccount).catch(() => null)
    : null;

  if (!freshCompany || freshCompany.status !== 'connected' || !freshCompany.accessToken) {
    return { success: false, enviados: 0, omitidos: 0, fallidos: 0 };
  }

  const todosPosts = await getBlogPosts().catch(() => []);
  if (!Array.isArray(todosPosts) || todosPosts.length === 0) {
    return { success: true, enviados: 0, omitidos: 0, fallidos: 0 };
  }

  const ahoraMs = Date.now();
  const topeDiario = Number(ajustes.topeDiario) || 40;
  let enviados = 0;
  let omitidos = 0;
  let fallidos = 0;

  for (const suscriptor of activos) {
    if (enviados >= topeDiario) {
      omitidos += 1;
      continue;
    }

    const fechaBaseStr = suscriptor.ultimoMensualAt || suscriptor.fechaConsentimiento;
    const fechaBaseMs = fechaBaseStr ? new Date(fechaBaseStr).getTime() : 0;
    const diffMs = ahoraMs - (Number.isNaN(fechaBaseMs) ? 0 : fechaBaseMs);

    if (diffMs < TREINTA_DIAS_MS) {
      omitidos += 1;
      continue;
    }

    // Buscar notas publicadas después de la fecha base
    const postsNuevos = todosPosts.filter((p: any) => {
      const pubMs = p.publishedAt ? new Date(p.publishedAt).getTime() : 0;
      return !Number.isNaN(pubMs) && pubMs > fechaBaseMs;
    });

    if (postsNuevos.length === 0) {
      omitidos += 1;
      continue;
    }

    const bajaUrl = `https://akproducciones.uy/api/suscribirse/baja?token=${encodeURIComponent(suscriptor.tokenBaja)}`;
    const nombreSaluto = suscriptor.nombre ? `, ${suscriptor.nombre}` : '';
    const subject = `Resumen mensual de consejos de AK Producciones`;

    let htmlPosts = '';
    for (const p of postsNuevos.slice(0, 5)) {
      const postUrl = `https://akproducciones.uy/blog/${p.slug}`;
      htmlPosts += `
        <div style="margin-bottom: 20px; padding-bottom: 15px; border-bottom: 1px solid #e2e8f0;">
          <h3 style="font-size: 18px; margin: 0 0 6px 0; color: #0f172a;">
            <a href="${postUrl}" style="color: #b91c1c; text-decoration: none;">${p.title}</a>
          </h3>
          <p style="font-size: 14px; color: #334155; margin: 0 0 10px 0;">${p.excerpt || ''}</p>
          <a href="${postUrl}" style="font-size: 13px; font-weight: 700; color: #b91c1c; text-decoration: none;">Leer completo →</a>
        </div>
      `;
    }

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #0f172a; line-height: 1.6; background-color: #ffffff;">
        <p style="font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #b91c1c; margin: 0 0 8px 0;">
          Resumen mensual · Blog AK Producciones
        </p>
        <h1 style="font-size: 22px; line-height: 1.3; margin: 0 0 16px 0; color: #0f172a;">
          Hola${nombreSaluto}, acá tenés las últimas notas del mes
        </h1>
        ${htmlPosts}
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 28px 0 16px 0;" />
        <p style="font-size: 12px; color: #64748b; margin: 0 0 6px 0;">
          Recibís este resumen porque te suscribiste a nuestros consejos.
        </p>
        <p style="font-size: 12px; color: #64748b; margin: 0;">
          ¿No querés recibir más mails? <a href="${bajaUrl}" style="color: #475569; text-decoration: underline;">Date de baja con un clic acá</a>.
        </p>
      </div>
    `;

    try {
      await sendGoogleGmailMessage(freshCompany, suscriptor.email, subject, html);

      // Marcar ultimoMensualAt atómicamente por persona
      const ahoraIso = new Date().toISOString();
      await mutateGenericJsonArray<SuscriptorBlog>(SUSCRIPTORES_FILE, (actual) => {
        const lista = Array.isArray(actual) ? [...actual] : [];
        const idx = lista.findIndex((s) => normalizeEmail(s.email) === normalizeEmail(suscriptor.email));
        if (idx >= 0) {
          lista[idx] = { ...lista[idx], ultimoMensualAt: ahoraIso };
        }
        return lista;
      });

      enviados += 1;
    } catch {
      fallidos += 1;
    }
  }

  return {
    success: true,
    enviados,
    omitidos,
    fallidos,
  };
}

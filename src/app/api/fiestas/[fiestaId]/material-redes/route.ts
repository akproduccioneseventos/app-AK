import { NextResponse } from 'next/server';
import JSZip from 'jszip';
import { requirePermiso } from '@/lib/auth/require-session';
import { PERMISOS } from '@/lib/auth/perfiles';
import { fotosPromocionalesDeFiesta, tienePermisoPromocional } from '@/lib/asistente/comercial-borrador';
import { validarFiestaIdSeguro } from '@/lib/security/safe-fiesta-file';
import { getFiestaById } from '@/app/actions/fiesta-actual';
import { construirEstiloJson } from '@/lib/video-vida/estilo-video';

const MAX_TOTAL_SIZE = 100 * 1024 * 1024; // 100MB
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB per file
const FETCH_TIMEOUT_MS = 15_000;

const ALLOWED_DOMAINS = [
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
  'lh3.googleusercontent.com',
];

function isUrlAllowed(urlStr: string): boolean {
  if (urlStr.startsWith('data:')) return true;
  try {
    const url = new URL(urlStr);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    const hostname = url.hostname;
    if (process.env.NODE_ENV === 'development' && (hostname === 'localhost' || hostname === '127.0.0.1')) {
      return true;
    }
    return (
      hostname === 'firebasestorage.googleapis.com' ||
      hostname === 'storage.googleapis.com' ||
      hostname.endsWith('.firebasestorage.app') ||
      hostname.endsWith('.storage.googleapis.com') ||
      hostname.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function mapearEstacionCarpeta(sourceModule?: string | null): string {
  if (!sourceModule) return 'muro';
  const mod = sourceModule.toLowerCase().trim().replace(/_/g, '-');
  if (mod.includes('fotocabina')) return 'fotocabina';
  if (mod.includes('360')) return 'plataforma-360';
  if (mod.includes('vogue') || mod.includes('bogue') || mod.includes('boomerang')) return 'vogue';
  if (mod.includes('espejo')) return 'espejo';
  if (mod.includes('pantalla') || mod.includes('totem')) return 'pantalla-gigante';
  if (mod.includes('barra') || mod.includes('trago')) return 'barra';
  return 'muro';
}

function nombreDe(url: string, id: string, mediaType?: string): string {
  if (url.startsWith('data:')) {
    const ext = mediaType === 'video' ? 'mp4' : 'jpg';
    return `${id}.${ext}`;
  }
  const crudo = url.split('/').pop()?.split('?')[0] || `${id}.${mediaType === 'video' ? 'mp4' : 'jpg'}`;
  try {
    const dec = decodeURIComponent(crudo).split('/').pop() || crudo;
    if (!dec.includes('.')) {
      return `${dec}.${mediaType === 'video' ? 'mp4' : 'jpg'}`;
    }
    return dec;
  } catch {
    return crudo;
  }
}

export async function GET(request: Request, props: { params: Promise<{ fiestaId: string }> }) {
  const auth = await requirePermiso(PERMISOS.CRM);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: 403 });
  }

  const params = await props.params;
  const { fiestaId } = params;

  const safeFiestaId = validarFiestaIdSeguro(fiestaId);
  if (!safeFiestaId) {
    return NextResponse.json({ error: 'El ID de la fiesta es obligatorio o no es válido.' }, { status: 400 });
  }

  const permitido = await tienePermisoPromocional(safeFiestaId);
  if (!permitido) {
    return NextResponse.json(
      { error: 'Esta fiesta no tiene permiso para usar las fotos en redes' },
      { status: 403 }
    );
  }

  try {
    const fiesta = await getFiestaById(safeFiestaId).catch(() => null);
    const fotos = await fotosPromocionalesDeFiesta(safeFiestaId);
    if (!fotos || fotos.length === 0) {
      return NextResponse.json({ error: 'No hay fotos promocionales para esta fiesta.' }, { status: 404 });
    }

    const zip = new JSZip();
    zip.file('estilo.json', JSON.stringify(construirEstiloJson(fiesta ?? undefined), null, 2));
    let totalSize = 0;
    let limitExceeded = false;
    let incluidas = 0;
    const faltan: string[] = [];
    const usados = new Map<string, number>();

    const nombreSinRepetir = (carpeta: string, nombre: string) => {
      const clave = `${carpeta}/${nombre}`;
      const veces = (usados.get(clave) || 0) + 1;
      usados.set(clave, veces);
      if (veces === 1) return nombre;
      const punto = nombre.lastIndexOf('.');
      return punto > 0 ? `${nombre.slice(0, punto)}-${veces}${nombre.slice(punto)}` : `${nombre}-${veces}`;
    };

    for (let i = 0; i < fotos.length; i++) {
      const foto = fotos[i];
      const url = foto.url;
      if (!url || !isUrlAllowed(url)) {
        faltan.push(`Foto ${i + 1}: URL no permitida o vacía`);
        continue;
      }

      const carpeta = mapearEstacionCarpeta(foto.sourceModule);
      const nombreBase = nombreDe(url, `foto-${i + 1}`, foto.mediaType);
      const nombreFinal = nombreSinRepetir(carpeta, nombreBase);

      try {
        if (url.startsWith('data:')) {
          const parts = url.split(',');
          if (parts.length < 2) continue;
          const mimeMatch = parts[0].match(/:(.*?);/);
          const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
          const buffer = Buffer.from(parts[1], 'base64');

          if (buffer.byteLength > MAX_FILE_SIZE) {
            faltan.push(`${nombreFinal}: Excede 25MB`);
            continue;
          }
          if (totalSize + buffer.byteLength > MAX_TOTAL_SIZE) {
            limitExceeded = true;
            break;
          }

          totalSize += buffer.byteLength;
          zip.folder(carpeta)?.file(nombreFinal, buffer);
          incluidas++;
        } else {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

          let res: Response;
          try {
            res = await fetch(url, {
              signal: controller.signal,
              redirect: 'error',
            });
          } finally {
            clearTimeout(timeoutId);
          }

          if (!res.ok) {
            faltan.push(`${nombreFinal}: Error ${res.status} al descargar`);
            continue;
          }

          const contentLengthHeader = res.headers?.get?.('content-length');
          if (contentLengthHeader) {
            const len = parseInt(contentLengthHeader, 10);
            if (!isNaN(len) && len > MAX_FILE_SIZE) {
              faltan.push(`${nombreFinal}: Excede 25MB`);
              continue;
            }
          }

          const arrayBuffer = await res.arrayBuffer();
          if (arrayBuffer.byteLength > MAX_FILE_SIZE) {
            faltan.push(`${nombreFinal}: Excede 25MB`);
            continue;
          }

          if (totalSize + arrayBuffer.byteLength > MAX_TOTAL_SIZE) {
            limitExceeded = true;
            break;
          }

          totalSize += arrayBuffer.byteLength;
          zip.folder(carpeta)?.file(nombreFinal, arrayBuffer);
          incluidas++;
        }
      } catch (err: any) {
        faltan.push(`${nombreFinal}: ${err?.name === 'AbortError' ? 'Tiempo agotado' : 'Error de red'}`);
      }
    }

    if (incluidas === 0) {
      return NextResponse.json({
        error: 'No se pudo descargar ningún archivo de material para redes.',
        detalles: faltan
      }, { status: 502 });
    }

    if (faltan.length > 0 || limitExceeded) {
      const reporte = [
        `Archivos incluidos en el ZIP de redes: ${incluidas}`,
        limitExceeded ? 'Aviso: Se alcanzó el límite de tamaño total permitido (100MB).' : '',
        faltan.length > 0 ? `Archivos omitidos o con advertencia (${faltan.length}):` : '',
        ...faltan.map(f => `- ${f}`)
      ].filter(Boolean).join('\n');
      zip.file('ATENCION-FALTAN-ARCHIVOS.txt', reporte);
    }

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
    const headers = new Headers();
    headers.set('Content-Type', 'application/zip');
    headers.set('Content-Disposition', `attachment; filename="material-redes-${safeFiestaId}.zip"`);
    headers.set('X-Fotos-Incluidas', String(incluidas));

    return new NextResponse(new Uint8Array(zipBuffer), { status: 200, headers });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Error al generar el archivo ZIP de material para redes.' }, { status: 500 });
  }
}

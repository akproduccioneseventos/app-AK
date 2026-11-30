import { NextResponse } from 'next/server';
import JSZip from 'jszip';
import { getLifeStoryVideoPhotos } from '@/app/actions/fiesta/video-vida.actions';
import { getFiestaById } from '@/app/actions/fiesta-actual';
import { hasAppSession } from '@/lib/auth/require-session';
import { requireEventPermission } from '@/lib/auth/event-access';
import { PERMISOS } from '@/lib/auth/perfiles';
import { validarFiestaIdSeguro } from '@/lib/security/safe-fiesta-file';

const MAX_TOTAL_SIZE = 50 * 1024 * 1024; // 50MB
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25MB per photo
const FETCH_TIMEOUT_MS = 15_000;

const ALLOWED_DOMAINS = [
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
  'lh3.googleusercontent.com'
];

function isUrlAllowed(urlStr: string): boolean {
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

export async function GET(request: Request, props: { params: Promise<{ fiestaId: string }> }) {
  if (!(await hasAppSession())) return new NextResponse('Unauthorized', { status: 401 });
  const params = await props.params;
  const { fiestaId } = params;

  const safeFiestaId = validarFiestaIdSeguro(fiestaId);
  if (!safeFiestaId) {
    return NextResponse.json({ error: 'Fiesta ID is required or invalid.' }, { status: 400 });
  }

  try {
    await requireEventPermission(safeFiestaId, [PERMISOS.ORGANIZACION, PERMISOS.NOCHE, PERMISOS.ADMINISTRACION]);
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'No autorizado para descargar este evento.' }, { status: 403 });
  }

  try {
    const lectura = await getLifeStoryVideoPhotos(safeFiestaId);
    if (lectura.estado === 'error') {
      return NextResponse.json({ error: lectura.error }, { status: 502 });
    }
    const photoUrls = lectura.urls;

    if (photoUrls.length === 0) {
      return NextResponse.json({ error: 'No photos found for this event.' }, { status: 404 });
    }

    const zip = new JSZip();
    let totalSize = 0;
    let limitExceeded = false;
    const faltan: string[] = [];
    for (let i = 0; i < lectura.fallidas; i++) faltan.push('una foto (no se pudo leer del almacenamiento)');
    const usados = new Map<string, number>();
    let incluidas = 0;

    try {
      const fiesta = await getFiestaById(safeFiestaId).catch(() => null);
      const estilo = fiesta?.invitacionConfig || fiesta || {};
      zip.file('estilo.json', JSON.stringify(estilo, null, 2));
    } catch {
      zip.file('estilo.json', JSON.stringify({}, null, 2));
    }

    const nombreSinRepetir = (nombre: string) => {
      const veces = (usados.get(nombre) || 0) + 1;
      usados.set(nombre, veces);
      if (veces === 1) return nombre;
      const punto = nombre.lastIndexOf('.');
      return punto > 0 ? `${nombre.slice(0, punto)}-${veces}${nombre.slice(punto)}` : `${nombre}-${veces}`;
    };

    const nombreDe = (url: string) => {
      const crudo = url.split('/').pop()?.split('?')[0] || 'foto.jpg';
      try { return decodeURIComponent(crudo).split('/').pop() || crudo; } catch { return crudo; }
    };

    for (const url of photoUrls) {
      if (!isUrlAllowed(url)) {
        faltan.push(`${nombreDe(url)} (URL no permitida)`);
        continue;
      }

      try {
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
          faltan.push(`${nombreDe(url)} (error ${res.status} al descargar)`);
          continue;
        }

        const contentLengthHeader = res.headers?.get?.('content-length');
        if (contentLengthHeader) {
          const len = parseInt(contentLengthHeader, 10);
          if (!isNaN(len) && len > MAX_FILE_SIZE) {
            faltan.push(`${nombreDe(url)} (excede 25MB)`);
            continue;
          }
        }

        const arrayBuffer = await res.arrayBuffer();
        if (arrayBuffer.byteLength > MAX_FILE_SIZE) {
          faltan.push(`${nombreDe(url)} (excede 25MB)`);
          continue;
        }

        if (totalSize + arrayBuffer.byteLength > MAX_TOTAL_SIZE) {
          limitExceeded = true;
          break;
        }

        totalSize += arrayBuffer.byteLength;
        const nombreBase = nombreDe(url);
        const nombreFinal = nombreSinRepetir(nombreBase);
        zip.file(nombreFinal, arrayBuffer);
        incluidas++;
      } catch (err: any) {
        faltan.push(`${nombreDe(url)} (${err?.name === 'AbortError' ? 'tiempo agotado' : 'error de red'})`);
      }
    }

    if (incluidas === 0) {
      return NextResponse.json({
        error: 'No se pudo descargar ninguna foto de la historia de vida.',
        detalles: faltan
      }, { status: 502 });
    }

    if (faltan.length > 0 || limitExceeded) {
      const reporte = [
        `Fotos incluidas en el archivo ZIP: ${incluidas}`,
        limitExceeded ? 'Aviso: Se alcanzó el límite de tamaño total permitido (50MB).' : '',
        faltan.length > 0 ? `Fotos omitidas o con advertencia (${faltan.length}):` : '',
        ...faltan.map(f => `- ${f}`)
      ].filter(Boolean).join('\n');
      zip.file('FALTAN_FOTOS.txt', reporte);
    }

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
    const headers = new Headers();
    headers.set('Content-Type', 'application/zip');
    headers.set('Content-Disposition', `attachment; filename="video-vida-${safeFiestaId}.zip"`);
    headers.set('X-Fotos-Pedidas', String(photoUrls.length + lectura.fallidas));
    headers.set('X-Fotos-Incluidas', String(incluidas));
    headers.set('X-Fotos-Fallidas', String(faltan.length));

    return new NextResponse(new Uint8Array(zipBuffer), { status: 200, headers });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Error al generar el archivo ZIP de la historia de vida.' }, { status: 500 });
  }
}

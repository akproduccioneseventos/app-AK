import { NextRequest, NextResponse } from 'next/server';
import { getSignedUrl, extractStoragePath } from '@/lib/firebase/storage';
import { hasAppSession, requirePermisoAlguno } from '@/lib/auth/require-session';
import { PERMISOS } from '@/lib/auth/perfiles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CONTABILIDAD_PREFIXES = [
  'comprobantes/',
  'contratos/',
  'presupuestos/',
  'gastos/',
  'facturas/',
  'invoices/',
  'pagos/',
  'fiestas/',
];

const SUELDOS_PREFIXES = [
  'backups/',
  'sueldos/',
  'recibos-sueldo/',
];

export async function GET(request: NextRequest) {
  if (!(await hasAppSession())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawPath = searchParams.get('path');
  if (!rawPath) {
    return NextResponse.json({ error: 'Falta el path del archivo' }, { status: 400 });
  }

  // Prevent directory traversal
  if (rawPath.includes('..') || rawPath.includes('\0')) {
    return NextResponse.json({ error: 'Ruta no válida' }, { status: 403 });
  }

  let storagePath: string;
  try {
    storagePath = extractStoragePath(rawPath);
  } catch {
    return NextResponse.json({ error: 'Ruta de almacenamiento no válida' }, { status: 400 });
  }

  if (storagePath.includes('..')) {
    return NextResponse.json({ error: 'Ruta no válida' }, { status: 403 });
  }

  // Check permissions based on prefix
  const isSueldosPrefix = SUELDOS_PREFIXES.some(prefix => storagePath.startsWith(prefix));
  const isContabilidadPrefix = CONTABILIDAD_PREFIXES.some(prefix => storagePath.startsWith(prefix));

  if (isSueldosPrefix) {
    try {
      await requirePermisoAlguno(PERMISOS.SUELDOS, PERMISOS.ADMINISTRACION);
    } catch {
      return NextResponse.json({ error: 'Tu perfil no tiene acceso a este archivo de sueldos o respaldos.' }, { status: 403 });
    }
  } else if (isContabilidadPrefix || storagePath.length > 0) {
    try {
      await requirePermisoAlguno(PERMISOS.CONTABILIDAD, PERMISOS.ADMINISTRACION);
    } catch {
      return NextResponse.json({ error: 'Tu perfil no tiene acceso a este archivo.' }, { status: 403 });
    }
  } else {
    return NextResponse.json({ error: 'Prefijo de archivo desconocido o no permitido.' }, { status: 403 });
  }

  try {
    // Generate signed URL valid for 30 minutes
    const signedUrl = await getSignedUrl(storagePath, 30 * 60 * 1000);
    if (!signedUrl) {
      return NextResponse.json({ error: 'No se pudo generar el enlace firmado' }, { status: 404 });
    }
    return NextResponse.redirect(signedUrl);
  } catch (err: any) {
    const message = err?.message || '';
    if (message.includes('signBlob') || message.includes('iam.serviceAccounts.signBlob') || message.includes('credentials') || message.includes('permission')) {
      return NextResponse.json({
        error: 'El servidor de Firebase Storage no cuenta con el permiso de firma requerido (iam.serviceAccounts.signBlob). Verifique la configuración de credenciales de Service Account.'
      }, { status: 502 });
    }
    return NextResponse.json({ error: message || 'Error al generar la URL firmada' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { enforcePublicRateLimit } from '@/lib/commercial/public-rate-limit';
import { registrarSuscriptorBlog } from '@/lib/blog/suscriptores';

function parseConsentimiento(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value === 'string') {
    const clean = value.trim().toLowerCase();
    return clean === 'true' || clean === 'on' || clean === '1' || clean === 'si' || clean === 'sí';
  }
  return false;
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV !== 'test') {
    try {
      await enforcePublicRateLimit({
        scope: 'suscripcion-blog-api',
        limit: 5,
        windowMs: 60_000,
      });
    } catch {
      return NextResponse.json(
        { success: false, message: 'Aguardá un momento antes de reintentar.' },
        { status: 429 },
      );
    }
  }

  let email = '';
  let nombre: string | undefined = undefined;
  let consentimiento = false;

  const contentType = request.headers.get('content-type') || '';

  try {
    if (contentType.includes('application/json')) {
      const body = (await request.json()) as Record<string, unknown>;
      email = typeof body?.email === 'string' ? body.email : '';
      nombre = typeof body?.nombre === 'string' ? body.nombre : undefined;
      consentimiento = parseConsentimiento(body?.consentimiento ?? body?.acepta);
    } else {
      const formData = await request.formData();
      email = String(formData.get('email') || '');
      const nForm = formData.get('nombre');
      nombre = nForm !== null ? String(nForm) : undefined;
      consentimiento = parseConsentimiento(
        formData.get('consentimiento') ?? formData.get('acepta'),
      );
    }
  } catch {
    return NextResponse.json(
      { success: false, message: 'No pudimos leer los datos enviados.' },
      { status: 400 },
    );
  }

  const resultado = await registrarSuscriptorBlog({ email, consentimiento, nombre });
  return NextResponse.json(
    { success: resultado.success, message: resultado.message },
    { status: resultado.success ? 200 : 400 },
  );
}

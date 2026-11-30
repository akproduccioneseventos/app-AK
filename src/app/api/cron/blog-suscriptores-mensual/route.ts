import { NextResponse } from 'next/server';
import { abrirPuertaDeLaTarea, respuestaDeLaTarea } from '@/lib/automatico/puerta-de-las-tareas';
import { marcarCorrida } from '@/lib/automatico/tareas-automaticas';
import { enviarResumenMensualBlogASuscriptores } from '@/lib/blog/suscriptores';

export async function GET(request: Request) {
  return correrTarea(request);
}

export async function POST(request: Request) {
  return correrTarea(request);
}

async function correrTarea(request: Request) {
  try {
    const puerta = await abrirPuertaDeLaTarea(request, 'blog-suscriptores-mensual');
    if (!puerta.permitido) {
      return NextResponse.json({ error: puerta.mensaje }, { status: puerta.estado ?? 401 });
    }

    const resultado = await enviarResumenMensualBlogASuscriptores();
    if (resultado?.success !== false) {
      await marcarCorrida('blog-suscriptores-mensual');
    }

    return NextResponse.json(respuestaDeLaTarea(puerta, {
      ok: true,
      ...resultado,
    }));
  } catch (error: any) {
    console.error('[cron-blog-suscriptores-mensual] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Error al procesar el resumen mensual de suscriptores del blog' },
      { status: 500 }
    );
  }
}

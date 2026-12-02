import { NextResponse } from 'next/server';
import { sumarMomentoSimulador, MomentoSimulador } from '@/lib/marketing/medicion-simulador';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const momento = body?.momento as MomentoSimulador;

    if (!momento || !['empezo', 'termino', 'coordinoReunion'].includes(momento)) {
      return NextResponse.json({ error: 'Momento inválido' }, { status: 400 });
    }

    await sumarMomentoSimulador(momento).catch(() => undefined);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: true });
  }
}

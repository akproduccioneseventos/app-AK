import { NextResponse } from 'next/server';
import { checkFirestoreConnection } from '@/lib/firebase/firestore';
import { readData, type RegistroLecturaLenta } from '@/lib/data-service';
import { esLecturaFallida } from '@/lib/marca-de-lectura';

const startTime = Date.now();

export async function GET() {
  let firebaseOk = false;
  try {
    firebaseOk = await checkFirestoreConnection();
  } catch {
    firebaseOk = false;
  }

  const puedeLeerWorkspace = firebaseOk || process.env.AK_USE_LOCAL_JSON_ONLY === 'true';
  let googleWs: any = {};
  let lecturasLentas: RegistroLecturaLenta[] = [];
  let lecturaIncompleta = false;

  if (puedeLeerWorkspace) {
    const [wsLeido, lentasLeidas] = await Promise.all([
      readData<any>('google-workspace.json', {}),
      readData<RegistroLecturaLenta[]>('lecturas-lentas.json', []),
    ]);
    if (esLecturaFallida(wsLeido)) {
      lecturaIncompleta = true;
    } else {
      googleWs = wsLeido || {};
    }
    if (esLecturaFallida(lentasLeidas)) {
      lecturaIncompleta = true;
    } else if (Array.isArray(lentasLeidas)) {
      lecturasLentas = [...lentasLeidas]
        .sort((a, b) => String(b?.hora || '').localeCompare(String(a?.hora || '')))
        .slice(0, 20);
    }
  }
  const geminiKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
  const geminiOk = typeof geminiKey === 'string' && geminiKey.length > 0 && geminiKey !== 'dummy';
  const googleWorkspaceCredencialesDeLaApp = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
  const googleWorkspaceCuentaConectada = Boolean(
    googleWs?.isConnected || process.env.GOOGLE_WORKSPACE_PRIVATE_KEY,
  );
  const mailOk = Boolean(
    (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) ||
    (process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET) ||
    process.env.SMTP_HOST
  );
  const instagramOk = Boolean(
    (process.env.INSTAGRAM_ACCESS_TOKEN || process.env.META_INSTAGRAM_ACCESS_TOKEN) &&
    (process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || process.env.INSTAGRAM_USER_ID)
  );
  const mercadoPagoOk = Boolean(
    process.env.MERCADO_PAGO_ACCESS_TOKEN &&
    process.env.MERCADO_PAGO_WEBHOOK_SECRET
  );

  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    // Qué código atiende: el commit y cuándo se compiló (orden 92). Queda grabado en la compilación.
    version: process.env.NEXT_PUBLIC_AK_VERSION || 'desconocida',
    services: {
      firebase: firebaseOk,
      gemini: geminiOk,
      googleWorkspaceCredencialesDeLaApp,
      googleWorkspaceCuentaConectada,
      mail: mailOk,
      instagram: instagramOk,
      mercadoPago: mercadoPagoOk,
    },
    lecturasLentas,
    ...(lecturaIncompleta ? { lecturaIncompleta: true } : {}),
    environment: process.env.NODE_ENV ?? 'unknown',
    uptime: Math.floor((Date.now() - startTime) / 1000),
  });
}

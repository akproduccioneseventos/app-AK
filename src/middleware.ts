import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { BUDGET_VIEW_REGEX, PUBLIC_EXACT_PATHS, isPublicPathPrefix, esRutaPrivadaDelEquipo } from '@/lib/auth/public-paths';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session-constants';
import { esPedidoDeRobot } from '@/lib/auth/rutas-de-robots';

function isPublicPath(request: NextRequest): boolean {
  const { pathname, searchParams } = request.nextUrl;

  // Excepción especial para /evento/moderacion: solo si searchParams tiene modToken no vacío
  if (pathname.startsWith('/evento/moderacion')) {
    const modToken = searchParams.get('modToken');
    if (Boolean(modToken && modToken.trim())) {
      return true;
    }
    return false;
  }

  if (PUBLIC_EXACT_PATHS.has(pathname)) return true;
  if (isPublicPathPrefix(pathname)) return true;

  // Shared budget links validate their token inside the page.
  if (BUDGET_VIEW_REGEX.test(pathname)) return true;

  // Printable shared documents validate their token inside the page.
  if (pathname.endsWith('/pdf') || pathname.endsWith('/resumen-imprimible') || ((searchParams.get('tab') === 'pdf' || searchParams.get('subtab') === 'pdf') && searchParams.has('token'))) return true;

  // Provider shared views validate their token inside the page.
  const tab = searchParams.get('tab');
  if (
    (pathname.endsWith('/fotografia') ||
      pathname.endsWith('/catering') ||
      pathname.endsWith('/reposteria') ||
      (pathname.endsWith('/comida') && tab === 'catering') ||
      (pathname.endsWith('/show') && tab === 'fotografia')) &&
    searchParams.has('token')
  ) {
    return true;
  }

  return false;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Los robots que buscan WordPress, phpMyAdmin y archivos con contrasenas adentro
  // se van aca mismo, antes de hacer ningun trabajo. Ninguna de esas direcciones
  // existe en la app: antes cada intento despertaba al servidor, terminaba en la
  // pantalla de ingreso y quedaba anotado como error, tapando los errores de verdad.
  if (esPedidoDeRobot(pathname)) {
    return new NextResponse(null, { status: 404 });
  }

  const requestId = crypto.randomUUID().substring(0, 8);

  if (isPublicPath(request)) {
    const response = NextResponse.next();
    response.headers.set('x-request-id', requestId);
    return response;
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME);

  // Solo redirigir a /login cuando esRutaPrivadaDelEquipo(pathname) sea true y falte sessionCookie?.value.
  if (esRutaPrivadaDelEquipo(pathname) && !sessionCookie?.value) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }

  // Para cualquier otra URL desconocida (ej. /no-existe-xyz), dejar pasar NextResponse.next()
  // para que Next devuelva 404 real con not-found.tsx.
  const response = NextResponse.next();
  response.headers.set('x-request-id', requestId);
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)',
    // Las direcciones con punto no pasan por la regla de arriba. Los pedidos de
    // robots terminados en .php, .env y compania se agregan aparte para poder
    // cortarlos en la puerta.
    '/(.*)\\.(php|php7|phtml|asp|aspx|jsp|cgi|env|sql|bak|old)',
  ],
};

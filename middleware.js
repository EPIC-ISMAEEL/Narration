import { NextResponse } from 'next/server';

const PUBLIC = ['/login', '/setup'];

export function middleware(req) {
  const { pathname } = req.nextUrl;
  const has = req.cookies.get('narration_session');
  if (!has && !PUBLIC.includes(pathname)) return NextResponse.redirect(new URL('/login', req.url));
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next|api/m|api/files|icon.png|logo.png|logo-white.png|favicon.ico).*)'] };

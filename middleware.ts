import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Support any bookmarked legacy /ouradminportal or /admin paths seamlessly on sultanadmin.site
  if (pathname === '/ouradminportal' || pathname === '/ouradminportal/') {
    return NextResponse.redirect(new URL(`/${search}`, request.url));
  }
  if (pathname.startsWith('/ouradminportal/')) {
    const stripped = pathname.slice('/ouradminportal'.length);
    return NextResponse.redirect(new URL(`${stripped}${search}`, request.url));
  }
  if (pathname === '/admin' || pathname === '/admin/') {
    return NextResponse.redirect(new URL(`/${search}`, request.url));
  }
  if (pathname.startsWith('/admin/')) {
    const stripped = pathname.slice('/admin'.length);
    return NextResponse.redirect(new URL(`${stripped}${search}`, request.url));
  }

  return NextResponse.next();
}

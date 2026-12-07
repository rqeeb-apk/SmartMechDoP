export const ADMIN_SUBDOMAIN_HOST = 'admin3253.dr-mechasmart.online';
export const MAIN_PLATFORM_HOST = 'dr-mechasmart.online';

/**
 * Determines whether the current browser location should render
 * ONLY the separated Control Panel & Owner Console.
 *
 * - Production: strictly matches `admin3253.dr-mechasmart.online` (or `admin3253.*`).
 * - Main production domain (`dr-mechasmart.online` / `www.dr-mechasmart.online`): ALWAYS returns false.
 * - Local / Preview environments (localhost, 127.0.0.1, *.run.app, *.vercel.app):
 *   allows previewing the separated admin portal at `/admin3253` or `?portal=admin3253`.
 */
export function isAdminPortalHost(): boolean {
  if (typeof window === 'undefined') return false;

  const hostname = window.location.hostname.toLowerCase();
  const pathname = window.location.pathname.toLowerCase();
  const searchParams = new URLSearchParams(window.location.search);

  // Explicit subdomain match (production & custom DNS)
  if (hostname === ADMIN_SUBDOMAIN_HOST || hostname.startsWith('admin3253.')) {
    return true;
  }

  // Strictly block admin routes on the main public domain
  if (hostname === MAIN_PLATFORM_HOST || hostname === `www.${MAIN_PLATFORM_HOST}`) {
    return false;
  }

  // Allow explicit preview routing ONLY in local/preview hosts
  const isPreviewOrLocal =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.run.app') ||
    hostname.endsWith('.vercel.app');

  if (
    isPreviewOrLocal &&
    (pathname === '/admin3253' ||
      pathname.startsWith('/admin3253/') ||
      searchParams.get('portal') === 'admin3253')
  ) {
    return true;
  }

  return false;
}

export function getMainPlatformUrl(): string {
  if (typeof window === 'undefined') return `https://${MAIN_PLATFORM_HOST}/`;
  const hostname = window.location.hostname.toLowerCase();
  if (hostname === ADMIN_SUBDOMAIN_HOST || hostname.startsWith('admin3253.')) {
    return `https://${MAIN_PLATFORM_HOST}/`;
  }
  return `${window.location.origin}/`;
}

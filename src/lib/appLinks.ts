/**
 * Ссылки сайта → экраны приложения (Universal Links / App Links, задача B6).
 * Сайт отдаёт apple-app-site-association и assetlinks.json только для этих путей:
 *   /tracking?track=X, /kz/tracking?track=X      → /tracking/X (без номера — /track);
 *   /dashboard/orders/{id}, /kz/dashboard/orders/{id} → /order/{id} (ссылки из писем).
 * Остальное (novex://…, /verify-email?token=…) возвращается как есть.
 */
export function appPathFromLink(link: string): string {
  let url: URL;
  try {
    url = new URL(link, 'novex://app');
  } catch {
    return link;
  }
  // У https-ссылки путь в pathname; у novex://tracking/X «tracking» оказывается в host.
  const path =
    (url.protocol === 'novex:' && url.host !== 'app' ? `/${url.host}` : '') + url.pathname;
  const clean = path.replace(/^\/kz(?=\/)/, '').replace(/\/+$/, '');

  if (clean === '/tracking') {
    const number = url.searchParams.get('track')?.trim();
    return number ? `/tracking/${encodeURIComponent(number)}` : '/track';
  }
  const order = /^\/dashboard\/orders\/(\d+)$/.exec(clean);
  if (order) return `/order/${order[1]}`;
  return link;
}

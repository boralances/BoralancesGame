/**
 * Query parameters that work in both builds: `?a=b` on the site, `#/route?a=b` in the offline file.
 */
const isHashRouted = () => window.location.hash.startsWith('#/');

export function readQuery(): URLSearchParams {
  const { hash, search } = window.location;
  return new URLSearchParams(isHashRouted() ? hash.split('?')[1] ?? '' : search);
}

function urlFor(params: Record<string, string | undefined>): string {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1]))
  ).toString();
  const base = isHashRouted() ? window.location.hash.split('?')[0] : window.location.pathname;
  return query ? `${base}?${query}` : base;
}

export function pushQuery(params: Record<string, string | undefined>): void {
  window.history.pushState(null, '', urlFor(params));
}

export function replaceQuery(params: Record<string, string | undefined>): void {
  window.history.replaceState(null, '', urlFor(params));
}

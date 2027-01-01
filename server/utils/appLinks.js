const productionOrigin = 'https://quiz-platform-mt.vercel.app';
const developmentOrigin = 'http://localhost:5173';
const legacyAppHost = 'quiz-platform-dun.vercel.app';

function isLoopback(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  return host === 'localhost' || host.endsWith('.localhost') ||
    /^127\./.test(host) || host === '[::1]' || host === '[::]' || host === '0.0.0.0';
}

export function isHostedRuntime(env = process.env) {
  return env.NODE_ENV === 'production' || Boolean(env.VERCEL || env.VERCEL_ENV);
}

function asWebUrl(input, base) {
  const value = typeof input === 'string' ? input.trim() : '';
  if (!value || /[\u0000-\u001f\u007f\\]/.test(value) || value.startsWith('//')) return null;
  try {
    const url = new URL(value, base);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function resolvePublicAppOrigin(env = process.env) {
  const hosted = isHostedRuntime(env);
  for (const input of [env.APP_URL, env.FRONTEND_URL, env.CLIENT_URL, env.VERCEL_PROJECT_PRODUCTION_URL]) {
    const value = typeof input === 'string' ? input.trim() : '';
    if (!value) continue;
    const candidate = input === env.VERCEL_PROJECT_PRODUCTION_URL && !value.includes('://') ? `https://${value}` : value;
    const url = asWebUrl(candidate);
    if (!url || url.pathname !== '/' || url.search || url.hash) continue;
    if (hosted && (url.protocol !== 'https:' || isLoopback(url.hostname))) continue;
    return url.origin;
  }
  return hosted ? productionOrigin : developmentOrigin;
}

/** Build a durable app link; never infer an email's app URL from the incoming request. */
export function buildAppLink(path, { fallback = '/', allowExternal = false } = {}, env = process.env) {
  const origin = resolvePublicAppOrigin(env);
  const isAppUrl = url => (
    url.origin === origin ||
    isLoopback(url.hostname) ||
    url.hostname === legacyAppHost ||
    url.hostname === 'futurerobins.vercel.app' ||
    url.origin === productionOrigin
  );
  // Rebase old absolute app links (including local links) while retaining the exact destination.
  // Use URL setters rather than reparsing a pathname that might start with two slashes.
  const rebase = url => {
    const target = new URL(origin);
    target.pathname = url.pathname;
    target.search = url.search;
    target.hash = url.hash;
    return target.href;
  };
  const candidate = asWebUrl(path, origin);
  if (candidate && isAppUrl(candidate)) return rebase(candidate);
  if (candidate && allowExternal && candidate.protocol === 'https:') return candidate.href;
  const otherwise = asWebUrl(fallback, origin);
  return otherwise && isAppUrl(otherwise) ? rebase(otherwise) : `${origin}/`;
}

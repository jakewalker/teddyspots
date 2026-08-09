/**
 * Cloudflare Access JWT verification.
 *
 * Access already blocks unauthenticated requests at the edge before they reach
 * the Worker. This is defence in depth: if the Access application is ever
 * deleted, misconfigured, or its path pattern drifts away from /admin, these
 * checks still keep the admin routes shut rather than silently opening them to
 * the public internet.
 *
 * When ACCESS_TEAM_DOMAIN / ACCESS_AUD are unset (local `wrangler dev`),
 * verification is skipped — see requireAccess() in index.tsx for that gate.
 */

interface Jwk {
  kid: string;
  n: string;
  e: string;
}

/**
 * Access rotates its signing keys, so the JWKS is cached for an hour rather
 * than forever. Module scope persists across requests on a warm isolate.
 */
let keyCache: { keys: Map<string, CryptoKey>; at: number } | null = null;
const KEY_TTL_MS = 60 * 60 * 1000;

function b64urlToBytes(s: string): Uint8Array {
  const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlToJson(s: string): any {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));
}

async function loadKeys(teamDomain: string, now: number): Promise<Map<string, CryptoKey>> {
  if (keyCache && now - keyCache.at < KEY_TTL_MS) return keyCache.keys;

  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Access JWKS fetch failed: ${res.status}`);
  const { keys } = (await res.json()) as { keys: Jwk[] };

  const map = new Map<string, CryptoKey>();
  for (const jwk of keys) {
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    map.set(jwk.kid, key);
  }

  keyCache = { keys: map, at: now };
  return map;
}

/**
 * Verifies the Cf-Access-Jwt-Assertion header.
 * Returns the authenticated email, or null if the token is missing/invalid.
 */
export async function verifyAccessJwt(
  token: string | undefined,
  teamDomain: string,
  aud: string,
): Promise<string | null> {
  if (!token) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = b64urlToJson(parts[0]);
    if (header.alg !== 'RS256' || !header.kid) return null;

    const now = Date.now();
    const keys = await loadKeys(teamDomain, now);
    const key = keys.get(header.kid);
    if (!key) return null;

    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      b64urlToBytes(parts[2]),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!ok) return null;

    const claims = b64urlToJson(parts[1]);
    const nowSec = Math.floor(now / 1000);

    if (typeof claims.exp !== 'number' || claims.exp < nowSec) return null;
    if (typeof claims.nbf === 'number' && claims.nbf > nowSec + 60) return null;
    if (claims.iss !== `https://${teamDomain}`) return null;

    const audience: string[] = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audience.includes(aud)) return null;

    return typeof claims.email === 'string' ? claims.email : null;
  } catch {
    return null;
  }
}

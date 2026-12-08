import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const VALID_ROLES = new Set([
  'Hospital Administrator',
  'Pharmacy Manager',
  'Supply Chain Manager',
  'System Administrator',
]);

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  role: string;
  claims: Record<string, unknown>;
}

declare global {
  namespace Express {
    interface Request {
      firebaseUser?: VerifiedFirebaseUser;
    }
  }
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(`${normalized}${pad}`, 'base64');
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google securetoken certificates (HTTP ${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  const certs = (await res.json()) as Record<string, string>;
  cachedCerts = certs;
  certsExpiresAt = now + Math.max(60, ttlSeconds) * 1000;
  return cachedCerts;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string
): Promise<Record<string, unknown>> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Record<
    string,
    unknown
  >;

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase token header.');
  }

  const certs = await getGooglePublicCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    // Force refresh once in case Google rotated keys
    certsExpiresAt = 0;
    const refreshed = await getGooglePublicCerts();
    certPem = refreshed[header.kid];
  }
  if (!certPem) {
    throw new Error('Matching Google public key not found for Firebase token.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = base64UrlDecode(sigB64);
  if (!verifier.verify(certPem, signature)) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId) {
    throw new Error('Firebase token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Firebase token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new Error('Firebase token subject (uid) is missing.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Firebase token issued-at timestamp is invalid.');
  }

  return payload;
}

export function resolveTrustedRole(
  claims: Record<string, unknown>,
  trustedRolesMap: Record<string, string>
): string {
  // 1. Authoritative Firebase Auth custom claim (set via Admin SDK)
  if (typeof claims.role === 'string' && VALID_ROLES.has(claims.role)) {
    return claims.role;
  }

  const uid = String(claims.sub ?? '');
  const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : '';

  // 2. Server-side trusted role assignment registry
  if (uid && trustedRolesMap[uid] && VALID_ROLES.has(trustedRolesMap[uid])) {
    return trustedRolesMap[uid];
  }

  // 3. Optional environment-configured trusted admin/manager emails
  const adminEmails = (process.env.DAWAI_ADMIN_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (email && adminEmails.includes(email)) {
    return 'System Administrator';
  }

  const supplyEmails = (process.env.DAWAI_SUPPLY_MANAGER_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (email && supplyEmails.includes(email)) {
    return 'Supply Chain Manager';
  }

  const hospitalAdminEmails = (process.env.DAWAI_HOSPITAL_ADMIN_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (email && hospitalAdminEmails.includes(email)) {
    return 'Hospital Administrator';
  }

  // Default non-privileged operational role for public signups
  return 'Pharmacy Manager';
}

export function createFirebaseAuthMiddleware(
  getProjectId: () => string,
  getTrustedRolesMap: () => Record<string, string>
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Authentication required. Missing Firebase ID token.',
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({
        error: 'Authentication required. Empty Firebase ID token.',
      });
      return;
    }

    try {
      const projectId = getProjectId();
      const claims = await verifyFirebaseIdToken(token, projectId);
      const role = resolveTrustedRole(claims, getTrustedRolesMap());

      req.firebaseUser = {
        uid: String(claims.sub),
        email: typeof claims.email === 'string' ? claims.email : '',
        role,
        claims,
      };
      next();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid Firebase ID token.';
      res.status(401).json({ error: message });
    }
  };
}

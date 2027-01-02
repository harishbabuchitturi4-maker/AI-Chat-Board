import crypto from 'node:crypto';
import { AppError } from './errorMiddleware.js';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let firebaseAdminModule = null;
let adminInitialized = false;
let cachedCerts = null;
let certsExpiresAt = 0;

async function initFirebaseAdminIfConfigured() {
  if (adminInitialized && firebaseAdminModule) {
    return firebaseAdminModule;
  }

  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const hasServiceAccount = Boolean(serviceAccountRaw && serviceAccountRaw.trim().startsWith('{'));
  const hasAdc = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS);
  if (!hasServiceAccount && !hasAdc) {
    return null;
  }

  const { default: admin } = await import('firebase-admin');
  firebaseAdminModule = admin;

  if (admin.apps.length > 0) {
    adminInitialized = true;
    return admin;
  }

  if (hasServiceAccount) {
    try {
      const credential = JSON.parse(serviceAccountRaw);
      admin.initializeApp({
        credential: admin.credential.cert(credential),
        projectId: credential.project_id || process.env.FIREBASE_PROJECT_ID,
      });
      adminInitialized = true;
      return admin;
    } catch (err) {
      console.error('Failed to parse FIREBASE_SERVICE_ACCOUNT_JSON:', err.message);
    }
  }

  if (hasAdc) {
    try {
      admin.initializeApp({
        credential: admin.credential.applicationDefault(),
        projectId: process.env.FIREBASE_PROJECT_ID,
      });
      adminInitialized = true;
      return admin;
    } catch (err) {
      console.error('Failed to initialize Firebase Admin ADC:', err.message);
    }
  }

  return null;
}

async function fetchGooglePublicCerts() {
  const now = Date.now();
  if (cachedCerts && now < certsExpiresAt) {
    return cachedCerts;
  }

  const response = await fetch(GOOGLE_CERTS_URL);
  if (!response.ok) {
    throw new AppError(
      'Unable to fetch Firebase public keys for token verification.',
      503,
      'AUTH_KEY_FETCH_FAILED'
    );
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = await response.json();
  certsExpiresAt = now + maxAgeSeconds * 1000;
  return cachedCerts;
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64');
}

async function verifyFirebaseJwtWithPublicCerts(token, projectId) {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new AppError('Invalid authentication token format.', 401, 'INVALID_TOKEN');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;

  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
  } catch {
    throw new AppError('Malformed authentication token.', 401, 'INVALID_TOKEN');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new AppError('Unsupported authentication token algorithm.', 401, 'INVALID_TOKEN');
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new AppError('Authentication token key ID is invalid or expired.', 401, 'INVALID_TOKEN');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = base64UrlDecode(signatureB64);
  const isValidSignature = verifier.verify(certPem, signature);
  if (!isValidSignature) {
    throw new AppError('Invalid authentication token signature.', 401, 'INVALID_TOKEN');
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new AppError('Your session has expired. Please log in again.', 401, 'TOKEN_EXPIRED');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSeconds + 300) {
    throw new AppError('Authentication token issued-at time is invalid.', 401, 'INVALID_TOKEN');
  }
  if (payload.aud !== projectId) {
    throw new AppError('Authentication token audience mismatch.', 401, 'INVALID_TOKEN');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new AppError('Authentication token issuer mismatch.', 401, 'INVALID_TOKEN');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new AppError('Authentication token missing subject.', 401, 'INVALID_TOKEN');
  }

  return {
    uid: payload.sub,
    email: payload.email || null,
    name: payload.name || null,
  };
}

export function isClerkAuthConfigured() {
  const secret = process.env.CLERK_SECRET_KEY;
  return Boolean(secret && secret.trim() && !secret.startsWith('your_'));
}

export function isFirebaseServerAuthConfigured() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const hasProjectId = Boolean(projectId && projectId !== 'your_firebase_project_id');
  const hasServiceAccount = Boolean(
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim().startsWith('{') ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS
  );
  return hasProjectId || hasServiceAccount;
}

export function isAuthRequired() {
  return process.env.REQUIRE_AUTH === 'true';
}

export async function requireAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      if (!isAuthRequired()) {
        req.user = { uid: 'guest', email: null, name: 'Guest' };
        next();
        return;
      }
      throw new AppError('Authentication required. Please sign in to continue.', 401, 'AUTH_REQUIRED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      if (!isAuthRequired()) {
        req.user = { uid: 'guest', email: null, name: 'Guest' };
        next();
        return;
      }
      throw new AppError('Authentication token is missing.', 401, 'AUTH_REQUIRED');
    }

    if (isClerkAuthConfigured()) {
      const { verifyToken } = await import('@clerk/express');
      const payload = await verifyToken(token, {
        secretKey: process.env.CLERK_SECRET_KEY.trim(),
      });
      req.user = {
        uid: payload.sub,
        email: payload.email || null,
        name: payload.name || null,
        provider: 'clerk',
      };
      next();
      return;
    }

    const admin = await initFirebaseAdminIfConfigured();
    if (admin) {
      const decoded = await admin.auth().verifyIdToken(token);
      req.user = {
        uid: decoded.uid,
        email: decoded.email || null,
        name: decoded.name || null,
      };
      next();
      return;
    }

    const projectId = process.env.FIREBASE_PROJECT_ID;
    if (!projectId || projectId === 'your_firebase_project_id') {
      throw new AppError(
        'Firebase authentication is not configured on the server. Set FIREBASE_PROJECT_ID in .env.',
        503,
        'AUTH_NOT_CONFIGURED'
      );
    }

    req.user = await verifyFirebaseJwtWithPublicCerts(token, projectId);
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    if (err?.code === 'auth/id-token-expired' || err?.reason === 'token-expired') {
      next(new AppError('Your session has expired. Please log in again.', 401, 'TOKEN_EXPIRED'));
      return;
    }
    next(new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN'));
  }
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'graminartha_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const OAUTH_STATE_TTL_MS = 1000 * 60 * 10; // 10 minutes
const OAUTH_TICKET_TTL_MS = 1000 * 60 * 2; // 2 minutes

// Ephemeral fallback if SESSION_SECRET is unset (never hardcoded)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function normalizeSupabaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed.replace(/\/+$/, '');
  }
  return `https://${trimmed}.supabase.co`;
}

const supabaseUrl = normalizeSupabaseUrl(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
);
const supabasePublishableKey = (
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ''
).trim();
const supabaseSecretKey = (
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ''
).trim();

const rawGoogleClientIds = [
  (process.env.GOOGLE_CLIENT_ID || '').trim(),
  (process.env.CLIENT_ID || '').trim(),
].filter(Boolean);
const googleClientId =
  rawGoogleClientIds.find((id) => id.includes('.apps.googleusercontent.com')) ||
  rawGoogleClientIds[0] ||
  '';

const rawGoogleClientSecrets = [
  (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  (process.env.CLIENT_SECRET || '').trim(),
].filter(Boolean);
const googleClientSecret = rawGoogleClientSecrets[0] || '';

const supabaseAdmin: SupabaseClient | null =
  supabaseUrl && supabaseSecretKey
    ? createClient(supabaseUrl, supabaseSecretKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

const supabasePublic: SupabaseClient | null =
  supabaseUrl && supabasePublishableKey
    ? createClient(supabaseUrl, supabasePublishableKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

export interface ServerSessionPayload {
  userId: string;
  role: 'guest' | 'csc_operator';
  authMethod: 'guest' | 'google' | 'email';
  identifier: string;
  operatorName?: string;
  operatorEmail?: string;
  exp: number;
}

export interface LoginRecord {
  id: string;
  user_id: string;
  auth_method: 'guest' | 'google' | 'email';
  identifier: string;
  role: 'guest' | 'csc_operator';
  user_agent: string;
  logged_in_at: string;
  persisted_to_supabase: boolean;
}

interface SupabaseAuthSettingsSummary {
  google: boolean;
  email: boolean;
  anonymous: boolean;
}

interface DirectGoogleTicketPayload {
  userId: string;
  email: string;
  fullName: string;
  expiresAt: number;
}

// In-memory fallback mirror when login_records table is unavailable
const memoryLoginRecords: LoginRecord[] = [];
// Short-lived one-time tickets for completing direct Google OAuth inside iframe cookie partition
const pendingGoogleTickets = new Map<string, DirectGoogleTicketPayload>();

interface AuditSealInput {
  district: string;
  business_type: string;
  total_budget: number;
  subsidy_amount: number;
  net_loan: number;
  dscr: number;
  scheme_name: string;
  audit_status?: string;
  base_verify_url?: string;
}

interface AuditSealRecord {
  audit_id: string;
  sha256_fingerprint: string;
  timestamp: string;
  district: string;
  business_type: string;
  total_budget: number;
  subsidy_amount: number;
  net_loan_required: number;
  dscr: number;
  matched_scheme: string;
  audit_status: string;
  verify_url: string;
  qr_image_data_uri: string;
}

const VERIFIED_REPORTS_STORE = new Map<string, AuditSealRecord>();

function formatUtcTimestamp(date: Date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const min = String(date.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min} UTC`;
}

function buildCanonicalPayload(params: {
  district: string;
  business_type: string;
  total_budget: number;
  subsidy_amount: number;
  net_loan: number;
  dscr: number;
  scheme_name: string;
  timestamp: string;
}): string {
  return [
    params.district.trim(),
    params.business_type.trim(),
    Number(params.total_budget).toFixed(2),
    Number(params.subsidy_amount).toFixed(2),
    Number(params.net_loan).toFixed(2),
    Number(params.dscr).toFixed(2),
    params.scheme_name.trim(),
    params.timestamp,
  ].join('|');
}

function computeSha256(canonicalPayload: string): string {
  return crypto.createHash('sha256').update(canonicalPayload, 'utf8').digest('hex');
}

async function createAuditSeal(input: AuditSealInput): Promise<AuditSealRecord> {
  const timestamp = formatUtcTimestamp();
  const district = input.district.trim() || 'Davangere';
  const businessType = input.business_type.trim() || 'Rural Micro-Enterprise';
  const totalBudget = Number(input.total_budget) || 0;
  const subsidyAmount = Number(input.subsidy_amount) || 0;
  const netLoan = Number(input.net_loan) || 0;
  const dscr = Number(input.dscr) || 0;
  const schemeName = input.scheme_name.trim() || 'PM Mudra Yojana';
  const auditStatus = (input.audit_status || '3/3 BANKING CONSENSUS PASS').trim();
  const baseVerifyUrl = (input.base_verify_url || 'http://localhost:3000/api/v1/verify').replace(/\/+$/, '');

  const canonicalPayload = buildCanonicalPayload({
    district,
    business_type: businessType,
    total_budget: totalBudget,
    subsidy_amount: subsidyAmount,
    net_loan: netLoan,
    dscr,
    scheme_name: schemeName,
    timestamp,
  });

  const fullSha256 = computeSha256(canonicalPayload);
  const shortId = `GA-26091-${fullSha256.slice(0, 8).toUpperCase()}`;
  const verifyUrl = `${baseVerifyUrl}/${shortId}`;

  const qrImageDataUri = await QRCode.toDataURL(verifyUrl, {
    width: 180,
    margin: 2,
    color: {
      dark: '#4d6839',
      light: '#ffffff',
    },
  });

  const record: AuditSealRecord = {
    audit_id: shortId,
    sha256_fingerprint: fullSha256,
    timestamp,
    district,
    business_type: businessType,
    total_budget: totalBudget,
    subsidy_amount: subsidyAmount,
    net_loan_required: netLoan,
    dscr,
    matched_scheme: schemeName,
    audit_status: auditStatus,
    verify_url: verifyUrl,
    qr_image_data_uri: qrImageDataUri,
  };

  if (VERIFIED_REPORTS_STORE.size >= 1000) {
    const oldestKey = VERIFIED_REPORTS_STORE.keys().next().value;
    if (oldestKey) VERIFIED_REPORTS_STORE.delete(oldestKey);
  }
  VERIFIED_REPORTS_STORE.set(shortId, record);

  return record;
}

function verifyRecordIntegrity(
  auditId: string,
  candidateFigures: {
    district: string;
    business_type: string;
    total_budget: number;
    subsidy_amount: number;
    net_loan: number;
    dscr: number;
    scheme_name: string;
  }
): {
  found: boolean;
  authentic: boolean;
  expectedHash?: string;
  recomputedHash?: string;
  record?: AuditSealRecord;
} {
  const record = VERIFIED_REPORTS_STORE.get(auditId.trim().toUpperCase());
  if (!record) {
    return { found: false, authentic: false };
  }

  const canonical = buildCanonicalPayload({
    district: candidateFigures.district,
    business_type: candidateFigures.business_type,
    total_budget: candidateFigures.total_budget,
    subsidy_amount: candidateFigures.subsidy_amount,
    net_loan: candidateFigures.net_loan,
    dscr: candidateFigures.dscr,
    scheme_name: candidateFigures.scheme_name,
    timestamp: record.timestamp,
  });
  const recomputedHash = computeSha256(canonical);

  return {
    found: true,
    authentic: recomputedHash === record.sha256_fingerprint,
    expectedHash: record.sha256_fingerprint,
    recomputedHash,
    record,
  };
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function signData(rawJson: unknown): string {
  const encoded = Buffer.from(JSON.stringify(rawJson), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedData<T extends { exp?: number }>(token: string): T | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    if (!parsed || (typeof parsed.exp === 'number' && Date.now() > parsed.exp)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function signSessionToken(payload: ServerSessionPayload): string {
  return signData(payload);
}

function verifySessionToken(token: string): ServerSessionPayload | null {
  const parsed = verifySignedData<ServerSessionPayload>(token);
  if (!parsed || typeof parsed.exp !== 'number') return null;
  return parsed;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    parts.push('Secure');
    parts.push('Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isHttps) {
    parts.push('Secure');
    parts.push('Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function verifyMutationOrigin(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  const hasCustomHeader = req.headers['x-requested-with'] === 'GraminArthaApp';

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // Fall through to custom header check
    }
  }

  if (hasCustomHeader || !origin) {
    next();
    return;
  }

  res.status(403).json({ error: 'Forbidden origin' });
}

function isAllowedCallbackUrl(candidate: string): boolean {
  try {
    const parsed = new URL(candidate);
    if (
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1' &&
      !parsed.hostname.endsWith('.run.app')
    ) {
      return false;
    }
    return parsed.pathname === '/auth/callback' || parsed.pathname === '/auth/callback/';
  } catch {
    return false;
  }
}

function hasValidDirectGoogleCredentials(): { valid: boolean; reason?: string } {
  if (!googleClientId && !googleClientSecret) {
    return { valid: false };
  }
  if (!googleClientId || !googleClientSecret) {
    return {
      valid: false,
      reason:
        'Both CLIENT_ID (GOOGLE_CLIENT_ID) and CLIENT_SECRET (GOOGLE_CLIENT_SECRET) must be set in AI Studio Settings -> Secrets.',
    };
  }
  if (googleClientId.startsWith('GOCSPX-') || !googleClientId.includes('.apps.googleusercontent.com')) {
    return {
      valid: false,
      reason:
        'CLIENT_ID in Settings -> Secrets currently holds a Client Secret (GOCSPX-...) instead of a Google Client ID ending in .apps.googleusercontent.com.',
    };
  }
  if (googleClientSecret.indexOf('GOCSPX-', 7) !== -1) {
    return {
      valid: false,
      reason:
        'CLIENT_SECRET in Settings -> Secrets appears to be pasted twice (contains GOCSPX- twice). Keep only a single Client Secret value.',
    };
  }
  return { valid: true };
}

async function resolveOrCreateEmailUser(email: string, fullName: string): Promise<string> {
  const fallbackId = `google_${crypto.createHash('sha256').update(email).digest('hex').slice(0, 24)}`;
  if (!supabaseAdmin) return fallbackId;

  try {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: fullName, provider: 'google', role: 'csc_operator' },
    });
    if (data?.user?.id) {
      return data.user.id;
    }
    if (error) {
      const { data: listData } = await supabaseAdmin.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      const existing = listData?.users?.find(
        (u) => (u.email || '').toLowerCase() === email.toLowerCase()
      );
      if (existing?.id) {
        return existing.id;
      }
    }
  } catch (err) {
    console.error('[Supabase resolveOrCreateEmailUser error]:', err);
  }
  return fallbackId;
}

async function getSupabaseAuthSettings(): Promise<SupabaseAuthSettingsSummary> {
  const defaults: SupabaseAuthSettingsSummary = {
    google: false,
    email: false,
    anonymous: false,
  };
  if (!supabaseUrl || !supabasePublishableKey) return defaults;

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabasePublishableKey },
    });
    if (!response.ok) return defaults;
    const data = (await response.json()) as {
      external?: Record<string, boolean>;
    };
    return {
      google: Boolean(data?.external?.google),
      email: Boolean(data?.external?.email),
      anonymous: Boolean(data?.external?.anonymous_users),
    };
  } catch {
    return defaults;
  }
}

async function trackLoginRecord(
  req: Request,
  session: ServerSessionPayload
): Promise<LoginRecord> {
  const userAgent = String(req.headers['user-agent'] || 'Unknown').slice(0, 180);
  const loggedInAt = new Date().toISOString();
  let persistedToSupabase = false;

  if (supabaseAdmin) {
    try {
      const { error } = await supabaseAdmin.from('login_records').insert({
        user_id: session.userId,
        auth_method: session.authMethod,
        identifier: session.identifier,
        role: session.role,
        user_agent: userAgent,
        logged_in_at: loggedInAt,
      });
      if (!error) {
        persistedToSupabase = true;
      } else {
        console.error('[Supabase login_records insert error]:', error.message);
      }
    } catch (err) {
      console.error('[Supabase login_records insert exception]:', err);
    }
  }

  const record: LoginRecord = {
    id: crypto.randomUUID(),
    user_id: session.userId,
    auth_method: session.authMethod,
    identifier: session.identifier,
    role: session.role,
    user_agent: userAgent,
    logged_in_at: loggedInAt,
    persisted_to_supabase: persistedToSupabase,
  };

  memoryLoginRecords.unshift(record);
  if (memoryLoginRecords.length > 100) {
    memoryLoginRecords.length = 100;
  }

  return record;
}

function sendCallbackHtml(
  res: Response,
  messagePayload: Record<string, unknown>,
  statusText: string
): void {
  const safeJson = JSON.stringify(messagePayload).replace(/</g, '\\u003c');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Completing Sign-In</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #f3f7f4; color: #1e293b; }
      .box { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px 28px; max-width: 360px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
      p { margin: 8px 0 0; font-size: 14px; color: #475569; }
    </style>
  </head>
  <body>
    <div class="box">
      <strong>GraminArtha AI</strong>
      <p>${statusText}</p>
    </div>
    <script>
      (function () {
        var payload = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          setTimeout(function () { window.close(); }, 150);
        } else {
          setTimeout(function () { window.location.href = '/login'; }, 1200);
        }
      })();
    </script>
  </body>
</html>`);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  // OAuth popup callback handler (supports both Direct Google OAuth ?code=&state= and Supabase #access_token=)
  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const oauthErr =
      typeof req.query.error_description === 'string'
        ? req.query.error_description
        : typeof req.query.error === 'string'
          ? req.query.error
          : '';

    if (oauthErr) {
      sendCallbackHtml(
        res,
        { type: 'SUPABASE_OAUTH_ERROR', error: oauthErr },
        'Google sign-in could not be completed.'
      );
      return;
    }

    // Handle Direct Google OAuth authorization code when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are active
    if (code && state) {
      const parsedState = verifySignedData<{ nonce: string; redirectUri: string; exp: number }>(state);
      const directCreds = hasValidDirectGoogleCredentials();
      if (!parsedState || !directCreds.valid) {
        sendCallbackHtml(
          res,
          {
            type: 'SUPABASE_OAUTH_ERROR',
            error: directCreds.reason || 'Invalid or expired Google OAuth state.',
          },
          'Sign-in session expired. Please try again.'
        );
        return;
      }

      try {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: googleClientId,
            client_secret: googleClientSecret,
            redirect_uri: parsedState.redirectUri,
            grant_type: 'authorization_code',
          }).toString(),
        });

        const tokenData = (await tokenRes.json()) as {
          access_token?: string;
          error?: string;
          error_description?: string;
        };

        if (!tokenRes.ok || !tokenData.access_token) {
          sendCallbackHtml(
            res,
            {
              type: 'SUPABASE_OAUTH_ERROR',
              error: tokenData.error_description || tokenData.error || 'Google token exchange failed.',
            },
            'Could not verify Google sign-in.'
          );
          return;
        }

        const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        const profile = (await userInfoRes.json()) as {
          email?: string;
          email_verified?: boolean;
          name?: string;
        };

        if (!userInfoRes.ok || !profile.email || profile.email_verified === false) {
          sendCallbackHtml(
            res,
            {
              type: 'SUPABASE_OAUTH_ERROR',
              error: 'A verified Gmail / Google email is required to sign in.',
            },
            'Verified email required.'
          );
          return;
        }

        const email = profile.email.toLowerCase();
        const fullName = profile.name || email.split('@')[0];
        const userId = await resolveOrCreateEmailUser(email, fullName);

        const ticket = crypto.randomBytes(24).toString('base64url');
        pendingGoogleTickets.set(ticket, {
          userId,
          email,
          fullName,
          expiresAt: Date.now() + OAUTH_TICKET_TTL_MS,
        });

        sendCallbackHtml(
          res,
          { type: 'SUPABASE_OAUTH_SUCCESS', ticket },
          'Sign-in complete! Returning to GraminArtha AI...'
        );
        return;
      } catch {
        sendCallbackHtml(
          res,
          { type: 'SUPABASE_OAUTH_ERROR', error: 'Unexpected error communicating with Google.' },
          'Could not complete Google sign-in.'
        );
        return;
      }
    }

    // Fallback for Supabase OAuth fragment tokens (#access_token=...)
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Completing Sign-In</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #f3f7f4; color: #1e293b; }
      .box { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px 28px; max-width: 360px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
      p { margin: 8px 0 0; font-size: 14px; color: #475569; }
    </style>
  </head>
  <body>
    <div class="box">
      <strong>Completing Google Sign-In...</strong>
      <p id="status">Returning safely to GraminArtha AI.</p>
    </div>
    <script>
      (function () {
        var hashParams = new URLSearchParams(window.location.hash ? window.location.hash.slice(1) : '');
        var searchParams = new URLSearchParams(window.location.search || '');
        var accessToken = hashParams.get('access_token') || searchParams.get('access_token');
        var err = hashParams.get('error_description') || hashParams.get('error') || searchParams.get('error_description') || searchParams.get('error');

        if (window.opener) {
          if (err) {
            window.opener.postMessage({ type: 'SUPABASE_OAUTH_ERROR', error: err }, '*');
          } else if (accessToken) {
            window.opener.postMessage({ type: 'SUPABASE_OAUTH_SUCCESS', access_token: accessToken }, '*');
          } else {
            window.opener.postMessage({ type: 'SUPABASE_OAUTH_ERROR', error: 'No sign-in token returned from Google.' }, '*');
          }
          setTimeout(function () { window.close(); }, 150);
        } else {
          document.getElementById('status').textContent = err || 'Sign-in finished. You may close this tab and return to the app.';
          setTimeout(function () { window.location.href = '/login'; }, 1200);
        }
      })();
    </script>
  </body>
</html>`);
  });

  // Public Supabase client config & provider readiness (never returns secret keys)
  app.get('/api/auth/config', async (_req, res) => {
    const settings = await getSupabaseAuthSettings();
    const directCreds = hasValidDirectGoogleCredentials();
    res.json({
      supabaseConfigured: Boolean(supabaseUrl && supabasePublishableKey),
      supabaseUrl: supabaseUrl || null,
      supabasePublishableKey: supabasePublishableKey || null,
      googleEnabled: directCreds.valid || settings.google,
      googleMode: directCreds.valid ? 'direct' : settings.google ? 'supabase' : 'disabled',
      emailEnabled: settings.email,
    });
  });

  // Sanitized server health & integration diagnostics (booleans & public status only)
  app.get('/api/auth/health', async (_req, res) => {
    const settings = await getSupabaseAuthSettings();
    const directCreds = hasValidDirectGoogleCredentials();
    let tableReachable = false;
    let tableCount: number | null = null;
    let tableError: string | null = null;

    if (supabaseAdmin) {
      try {
        const { count, error } = await supabaseAdmin
          .from('login_records')
          .select('id', { count: 'exact', head: true });
        if (error) {
          tableError = error.message;
        } else {
          tableReachable = true;
          tableCount = count ?? 0;
        }
      } catch (err) {
        tableError = err instanceof Error ? err.message : 'Query failed';
      }
    } else {
      tableError = 'SUPABASE_SECRET_KEY is not configured.';
    }

    res.json({
      supabase: {
        urlConfigured: Boolean(supabaseUrl),
        publishableKeyConfigured: Boolean(supabasePublishableKey),
        secretKeyConfigured: Boolean(supabaseSecretKey),
      },
      database: {
        table: 'login_records',
        reachable: tableReachable,
        recordCount: tableCount,
        error: tableError,
      },
      directGoogleOAuth: directCreds,
      providers: settings,
    });
  });

  // Construct Google OAuth URL (supports Direct Google OAuth via Secrets OR Supabase Google Provider)
  app.get('/api/auth/google/url', async (req, res) => {
    const requestedRedirect =
      typeof req.query.redirectTo === 'string' ? req.query.redirectTo.trim() : '';
    const appOrigin = (process.env.APP_URL || '').replace(/\/+$/, '');
    const callbackUrl = isAllowedCallbackUrl(requestedRedirect)
      ? requestedRedirect
      : `${appOrigin || `http://localhost:${PORT}`}/auth/callback`;

    const directCreds = hasValidDirectGoogleCredentials();
    if (directCreds.reason) {
      res.status(400).json({ code: 'invalid_google_credentials', error: directCreds.reason });
      return;
    }

    if (directCreds.valid) {
      const state = signData({
        nonce: crypto.randomBytes(16).toString('hex'),
        redirectUri: callbackUrl,
        exp: Date.now() + OAUTH_STATE_TTL_MS,
      });
      const params = new URLSearchParams({
        client_id: googleClientId,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: 'openid email profile',
        access_type: 'offline',
        prompt: 'select_account',
        state,
      });
      res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
      return;
    }

    if (!supabaseUrl || !supabasePublishableKey) {
      res.status(503).json({
        error: 'Supabase URL and Publishable Key are not configured in Settings -> Secrets.',
      });
      return;
    }

    const settings = await getSupabaseAuthSettings();
    if (!settings.google) {
      res.status(400).json({
        code: 'google_provider_disabled',
        error:
          'Google Sign-In is not enabled yet. Either enable Google under Supabase Authentication -> Providers -> Google, or add your Google Client ID (ending in .apps.googleusercontent.com) and Client Secret as GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Settings -> Secrets.',
      });
      return;
    }

    const authUrl = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(
      callbackUrl
    )}`;
    res.json({ url: authUrl });
  });

  // Complete Direct Google OAuth from one-time popup ticket inside the iframe session
  app.post('/api/auth/google/complete', verifyMutationOrigin, async (req, res) => {
    const ticket = typeof req.body?.ticket === 'string' ? req.body.ticket.trim() : '';
    const entry = ticket ? pendingGoogleTickets.get(ticket) : undefined;
    if (!entry) {
      res.status(401).json({ error: 'Invalid or expired Google sign-in ticket.' });
      return;
    }
    pendingGoogleTickets.delete(ticket);
    if (Date.now() > entry.expiresAt) {
      res.status(401).json({ error: 'Google sign-in ticket expired. Please try again.' });
      return;
    }

    const session: ServerSessionPayload = {
      userId: entry.userId,
      role: 'csc_operator',
      authMethod: 'google',
      identifier: entry.email,
      operatorName: entry.fullName,
      operatorEmail: entry.email,
      exp: Date.now() + SESSION_TTL_MS,
    };

    const token = signSessionToken(session);
    const loginRecord = await trackLoginRecord(req, session);
    setSessionCookie(req, res, token);
    res.json({ token, session, loginRecord });
  });

  // Verify active session
  app.get('/api/auth/me', (req, res) => {
    const token = extractToken(req);
    const session = token ? verifySessionToken(token) : null;
    if (!session) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.json({ authenticated: true, session, token });
  });

  // Path A: Instant Rural Entrepreneur Guest Access (recorded in Supabase)
  app.post('/api/auth/guest', verifyMutationOrigin, async (req, res) => {
    let userId = `guest_${crypto.randomUUID()}`;

    if (supabasePublic) {
      try {
        const { data } = await supabasePublic.auth.signInAnonymously();
        if (data?.user?.id) {
          userId = data.user.id;
        }
      } catch {
        // Anonymous auth may be disabled in Supabase settings; proceed with guest UUID
      }
    }

    const session: ServerSessionPayload = {
      userId,
      role: 'guest',
      authMethod: 'guest',
      identifier: 'Rural Entrepreneur (Guest)',
      exp: Date.now() + SESSION_TTL_MS,
    };

    const token = signSessionToken(session);
    const loginRecord = await trackLoginRecord(req, session);
    setSessionCookie(req, res, token);
    res.json({ token, session, loginRecord });
  });

  // Path B1: Verify Supabase Google OAuth Access Token
  app.post('/api/auth/supabase-session', verifyMutationOrigin, async (req, res) => {
    const accessToken =
      typeof req.body?.access_token === 'string' ? req.body.access_token.trim() : '';
    const verifier = supabaseAdmin || supabasePublic;

    if (!accessToken || !verifier) {
      res.status(400).json({ error: 'Valid Supabase access token required.' });
      return;
    }

    const { data, error } = await verifier.auth.getUser(accessToken);
    if (error || !data?.user) {
      res.status(401).json({
        error: error?.message || 'Unable to verify Google/Supabase user session.',
      });
      return;
    }

    const user = data.user;
    const session: ServerSessionPayload = {
      userId: user.id,
      role: 'csc_operator',
      authMethod: 'google',
      identifier: user.email || user.id,
      operatorName:
        (user.user_metadata?.full_name as string) ||
        (user.user_metadata?.name as string) ||
        'Gram One CSC Operator',
      operatorEmail: user.email || undefined,
      exp: Date.now() + SESSION_TTL_MS,
    };

    const token = signSessionToken(session);
    const loginRecord = await trackLoginRecord(req, session);
    setSessionCookie(req, res, token);
    res.json({ token, session, loginRecord });
  });

  // Path B2: Gmail / Email & Password Sign-In / Sign-Up via Supabase Auth
  app.post('/api/auth/email', verifyMutationOrigin, async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const mode = req.body?.mode === 'signup' ? 'signup' : 'signin';

    if (!email || !email.includes('@') || password.length < 6) {
      res
        .status(400)
        .json({ error: 'Please enter a valid Gmail / email address and password (min 6 characters).' });
      return;
    }

    if (!supabasePublic) {
      res.status(503).json({
        error: 'Supabase credentials are not configured on the server yet.',
      });
      return;
    }

    const appOrigin = (process.env.APP_URL || '').replace(/\/+$/, '');
    const emailRedirectTo = appOrigin ? `${appOrigin}/login` : undefined;

    const authResult =
      mode === 'signup'
        ? await supabasePublic.auth.signUp({
            email,
            password,
            options: emailRedirectTo ? { emailRedirectTo } : undefined,
          })
        : await supabasePublic.auth.signInWithPassword({ email, password });

    if (authResult.error || !authResult.data?.user) {
      res.status(401).json({
        error: authResult.error?.message || 'Authentication failed.',
      });
      return;
    }

    if (mode === 'signup' && !authResult.data.session) {
      res.json({
        confirmationRequired: true,
        message: `Confirmation email sent to ${email}. Open your Gmail inbox, confirm your email, and then sign in.`,
      });
      return;
    }

    const user = authResult.data.user;
    const session: ServerSessionPayload = {
      userId: user.id,
      role: 'csc_operator',
      authMethod: 'email',
      identifier: user.email || email,
      operatorName: email.split('@')[0],
      operatorEmail: user.email || email,
      exp: Date.now() + SESSION_TTL_MS,
    };

    const token = signSessionToken(session);
    const loginRecord = await trackLoginRecord(req, session);
    setSessionCookie(req, res, token);
    res.json({ token, session, loginRecord });
  });

  // Protected: Fetch authenticated user's login tracking records
  app.get('/api/auth/login-history', async (req, res) => {
    const token = extractToken(req);
    const session = token ? verifySessionToken(token) : null;
    if (!session) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin
          .from('login_records')
          .select('id, user_id, auth_method, identifier, role, user_agent, logged_in_at')
          .eq('user_id', session.userId)
          .order('logged_in_at', { ascending: false })
          .limit(10);

        if (!error && Array.isArray(data)) {
          res.json({ records: data, source: 'supabase' });
          return;
        }
        if (error) {
          console.error('[Supabase login_records select error]:', error.message);
        }
      } catch (err) {
        console.error('[Supabase login_records select exception]:', err);
      }
    }

    const filtered = memoryLoginRecords
      .filter((r) => r.user_id === session.userId)
      .slice(0, 10);
    res.json({ records: filtered, source: 'memory' });
  });

  app.post('/api/auth/logout', verifyMutationOrigin, (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Create SHA-256 Audit Seal + QR Code Data URI for deterministic DPR figures (Zero PII)
  app.post('/api/v1/audit-seal', verifyMutationOrigin, async (req, res) => {
    const body = req.body ?? {};
    const district = typeof body.district === 'string' ? body.district.trim() : '';
    const businessType = typeof body.business_type === 'string' ? body.business_type.trim() : '';
    const schemeName = typeof body.scheme_name === 'string' ? body.scheme_name.trim() : '';
    const totalBudget = Number(body.total_budget);
    const subsidyAmount = Number(body.subsidy_amount);
    const netLoan = Number(body.net_loan);
    const dscr = Number(body.dscr);

    if (
      !district ||
      !businessType ||
      !schemeName ||
      !Number.isFinite(totalBudget) ||
      !Number.isFinite(subsidyAmount) ||
      !Number.isFinite(netLoan) ||
      !Number.isFinite(dscr)
    ) {
      res.status(400).json({ error: 'Missing or invalid deterministic DPR figures for audit seal.' });
      return;
    }

    const protoHeader = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
    const proto = protoHeader.split(',')[0].trim();
    const hostHeader = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
    const host = hostHeader.split(',')[0].trim();
    const appOrigin = (process.env.APP_URL || '').replace(/\/+$/, '') || `${proto}://${host}`;

    try {
      const record = await createAuditSeal({
        district,
        business_type: businessType,
        total_budget: totalBudget,
        subsidy_amount: subsidyAmount,
        net_loan: netLoan,
        dscr,
        scheme_name: schemeName,
        audit_status:
          typeof body.audit_status === 'string' && body.audit_status.trim()
            ? body.audit_status.trim()
            : '3/3 BANKING CONSENSUS PASS',
        base_verify_url: `${appOrigin}/api/v1/verify`,
      });
      res.json(record);
    } catch (err) {
      console.error('[AuditSeal create error]:', err);
      res.status(500).json({ error: 'Unable to generate DPR audit seal.' });
    }
  });

  // Verify whether candidate financial figures still match the SHA-256 audit seal (tamper detection)
  app.post('/api/v1/verify/check', (req, res) => {
    const body = req.body ?? {};
    const auditId = typeof body.audit_id === 'string' ? body.audit_id.trim().toUpperCase() : '';
    if (!auditId) {
      res.status(400).json({ error: 'Audit ID is required.' });
      return;
    }

    const result = verifyRecordIntegrity(auditId, {
      district: String(body.district ?? ''),
      business_type: String(body.business_type ?? ''),
      total_budget: Number(body.total_budget ?? 0),
      subsidy_amount: Number(body.subsidy_amount ?? 0),
      net_loan: Number(body.net_loan ?? 0),
      dscr: Number(body.dscr ?? 0),
      scheme_name: String(body.scheme_name ?? ''),
    });

    if (!result.found) {
      res.status(404).json({
        found: false,
        authentic: false,
        error: 'Invalid or unregistered DPR Audit ID',
      });
      return;
    }

    res.json(result);
  });

  // Live QR verification endpoint: returns JSON (?format=json) or crisp HTML confirmation card
  app.get('/api/v1/verify/:auditId', (req, res) => {
    const auditId = String(req.params.auditId || '').trim().toUpperCase();
    const record = VERIFIED_REPORTS_STORE.get(auditId);
    const wantsJson = req.query.format === 'json';

    if (!record) {
      if (wantsJson) {
        res.status(404).json({
          verified: false,
          error: 'Invalid or Tampered DPR Audit ID',
        });
        return;
      }

      res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Verification Failed — GraminArtha AI</title>
  </head>
  <body style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: #fdfdfd; padding: 24px; color: #141414; margin: 0;">
    <div style="max-width: 540px; margin: 28px auto; background: #ffffff; border: 2px solid #b91c1c; border-radius: 20px; padding: 28px; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.06);">
      <h2 style="color: #b91c1c; margin-top: 0; font-size: 20px;">✕ Invalid or Unverified DPR Audit ID</h2>
      <p style="font-size: 14px; color: #475569; line-height: 1.55;">
        Audit ID <strong>${escapeHtml(auditId)}</strong> was not found in the active verification registry or may have been altered.
      </p>
      <p style="font-size: 12px; color: #64748b; margin-top: 20px;">GraminArtha AI (SIH26091) · Integrity Check</p>
    </div>
  </body>
</html>`);
      return;
    }

    if (wantsJson) {
      res.json({ verified: true, record });
      return;
    }

    const fmtInr = (val: number) =>
      `Rs. ${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Verified Bankable DPR — ${escapeHtml(record.audit_id)}</title>
  </head>
  <body style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: linear-gradient(180deg, #dcecf5 0%, #fdfdfd 42%); min-height: 100vh; padding: 24px; color: #141414; margin: 0;">
    <div style="max-width: 560px; margin: 20px auto; background: #ffffff; border: 2px solid #627e4a; border-radius: 24px; padding: 28px; box-shadow: 0 18px 40px rgba(77, 104, 57, 0.12);">
      <div style="display: inline-block; background: rgba(98, 126, 74, 0.12); color: #4d6839; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; padding: 5px 10px; border-radius: 999px; margin-bottom: 12px;">
        GRAMINARTHA AI (SIH26091) · CRYPTOGRAPHIC SEAL
      </div>
      <h2 style="color: #4d6839; margin: 0 0 18px; font-size: 22px;">✓ Authentic Bankable DPR Verified</h2>
      <div style="background: #fafafa; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px; font-size: 14px; line-height: 1.7;">
        <p style="margin: 0 0 6px;"><strong>Audit ID:</strong> <span style="font-family: monospace;">${escapeHtml(record.audit_id)}</span></p>
        <p style="margin: 0 0 6px;"><strong>Status:</strong> <span style="color: #4d6839; font-weight: 700;">${escapeHtml(record.audit_status)}</span></p>
        <p style="margin: 0 0 6px;"><strong>District &amp; Unit:</strong> ${escapeHtml(record.district)} — ${escapeHtml(record.business_type)}</p>
        <p style="margin: 0 0 6px;"><strong>Matched Scheme:</strong> ${escapeHtml(record.matched_scheme)}</p>
        <p style="margin: 0 0 6px;"><strong>Total Project Cost:</strong> ${escapeHtml(fmtInr(record.total_budget))} (Subsidy: ${escapeHtml(fmtInr(record.subsidy_amount))})</p>
        <p style="margin: 0;"><strong>Net Bank Loan &amp; DSCR:</strong> ${escapeHtml(fmtInr(record.net_loan_required))} | DSCR: ${escapeHtml(record.dscr.toFixed(2))}x</p>
      </div>
      <div style="margin-top: 16px; padding: 12px 14px; background: #f8fafc; border-radius: 10px; border: 1px solid #e2e8f0;">
        <p style="font-size: 11px; color: #64748b; word-break: break-all; margin: 0; font-family: monospace;">
          <strong>SHA-256:</strong> ${escapeHtml(record.sha256_fingerprint)}
        </p>
      </div>
      <div style="margin-top: 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
        <span style="font-size: 12px; color: #475569;">Issued: ${escapeHtml(record.timestamp)}</span>
        <a href="/verify/${encodeURIComponent(record.audit_id)}" style="display: inline-block; background: #1e1e1e; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 600; padding: 8px 14px; border-radius: 999px;">
          Open Interactive Integrity Checker →
        </a>
      </div>
    </div>
  </body>
</html>`);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GraminArtha AI server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

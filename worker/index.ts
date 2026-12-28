import { Hono, type Context, type MiddlewareHandler } from 'hono';
import {
  createSessionToken,
  decryptSecret,
  encryptSecret,
  hashPassword,
  parseCookies,
  renderOAuthCallbackHtml,
  serializeCookie,
  sha256Hex,
  timingSafeEqual,
  verifyPassword,
  verifySessionToken,
} from './auth';
import releasesFeed from '../src/data/releases.json';
import { resolveMediaUrl } from './media';
import type { HonoAppEnv } from './types';

const SESSION_COOKIE_NAME = 'pd_session';
const STATE_COOKIE_NAME = 'pd_oauth_state_nonce';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MAX_OAUTH_STATES = 1000;

interface WorkerPendingState {
  nonceHash: string;
  redirectUri: string;
  expiresAt: number;
}

const workerOAuthStates = ((globalThis as typeof globalThis & {
  __pdWorkerOAuthStates?: Map<string, WorkerPendingState>;
}).__pdWorkerOAuthStates ??= new Map());

function parseSafeOrigin(raw?: string): string {
  const clean = String(raw || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

function getWorkerOrigin(c: Context<HonoAppEnv>, siteUrlOverride?: string): string {
  const override = parseSafeOrigin(siteUrlOverride);
  if (override) return override;
  const domain = String(c.env.APP_DOMAIN || '').trim();
  if (domain) {
    const parsed = parseSafeOrigin(domain.startsWith('http') ? domain : `https://${domain}`);
    if (parsed) return parsed;
  }
  return new URL(c.req.url).origin;
}

async function readSettingsMap(c: Context<HonoAppEnv>): Promise<Record<string, string>> {
  const res = await c.env.DB.prepare('SELECT key, value FROM settings').all<{
    key: string;
    value: string;
  }>();
  const map: Record<string, string> = {};
  for (const row of res.results || []) {
    map[row.key] = row.value;
  }
  return map;
}

async function writeSetting(c: Context<HonoAppEnv>, key: string, value: string): Promise<void> {
  await c.env.DB.prepare(
    `INSERT INTO settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  )
    .bind(key, value)
    .run();
}

function isSafeBrandingAsset(raw: string): boolean {
  const clean = (raw || '').trim();
  if (!clean) return true;
  if (clean.startsWith('https://') || clean.startsWith('http://') || clean.startsWith('/')) {
    return true;
  }
  return /^data:image\/(png|jpeg|webp|x-icon|vnd\.microsoft\.icon|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(
    clean
  );
}

function normalizeAndValidateTakaPulseUrl(
  raw: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return { ok: true, url: '' };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: 'Enter a valid TakaPulse App Base URL (e.g., https://pay.yourdomain.com).',
    };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'App Base URL must start with https:// or http://.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^fc00:|^fd[0-9a-f]{2}:|^fe80:/i.test(host)
  ) {
    return { ok: false, error: 'Enter a valid public TakaPulse App Base URL.' };
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return { ok: true, url: `${parsed.origin}${cleanPath}` };
}

async function readTakaPulseBrandKey(
  rawValue: string | undefined,
  sessionSecret: string | undefined
): Promise<string> {
  const clean = String(rawValue || '').trim();
  if (!clean) return '';
  if (clean.startsWith('enc:v1:')) {
    if (!String(sessionSecret || '').trim()) return '';
    return (await decryptSecret(clean, sessionSecret!)).trim();
  }
  return clean;
}

async function getEffectiveTakaPulseConfig(
  c: Context<HonoAppEnv>,
  preloadedSettings?: Record<string, string>
) {
  const settingsMap = preloadedSettings ?? (await readSettingsMap(c));
  const d1Enabled = settingsMap.takapulse_enabled;
  const d1BaseUrl = String(settingsMap.takapulse_base_url || '').trim().replace(/\/+$/, '');
  const d1BrandKey = await readTakaPulseBrandKey(
    settingsMap.takapulse_brand_key,
    c.env.SESSION_SECRET
  );

  const envBaseUrl = String(c.env.PAYMENT_GATEWAY_URL || '').trim().replace(/\/+$/, '');
  const envBrandKey = String(c.env.PAYMENT_GATEWAY_API_KEY || '').trim();

  const baseUrl = d1BaseUrl || envBaseUrl;
  const brandKey = d1BrandKey || envBrandKey;
  const hasBrandKey = Boolean(d1BrandKey);
  const enabled =
    d1Enabled === '1'
      ? true
      : d1Enabled === '0'
      ? false
      : Boolean(baseUrl && brandKey);

  return {
    enabled,
    takapulseEnabled: enabled ? ('1' as const) : ('0' as const),
    d1BaseUrl,
    baseUrl,
    brandKey,
    hasBrandKey,
    configured: Boolean(enabled && baseUrl && brandKey),
  };
}

const app = new Hono<HonoAppEnv>();

const noStore: MiddlewareHandler<HonoAppEnv> = async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store, no-cache, must-revalidate');
  c.header('Pragma', 'no-cache');
};

const attachUser: MiddlewareHandler<HonoAppEnv> = async (c, next) => {
  c.set('requestId', crypto.randomUUID());
  c.set('user', null);
  const auth = c.req.header('Authorization') || '';
  const cookies = parseCookies(c.req.header('Cookie'));
  const token = auth.startsWith('Bearer ')
    ? auth.slice(7).trim()
    : cookies[SESSION_COOKIE_NAME] || '';
  if (token) {
    const verified = await verifySessionToken(token, c.env);
    if (verified) {
      const row = await c.env.DB.prepare(
        'SELECT id, email, full_name, phone, role, wallet_balance_bdt, locale FROM users WHERE id = ?'
      )
        .bind(verified.sub)
        .first<{
          id: string;
          email: string;
          full_name: string;
          phone: string | null;
          role: 'buyer' | 'admin';
          wallet_balance_bdt: number;
          locale: 'en' | 'bn';
        }>();
      if (row) {
        c.set('user', {
          id: row.id,
          email: row.email,
          fullName: row.full_name,
          phone: row.phone,
          role: row.role,
          walletBalanceBdt: row.wallet_balance_bdt,
          locale: row.locale,
        });
      }
    }
  }
  await next();
};

app.use('*', attachUser);
app.use('/api/auth/*', noStore);
app.use('/api/user/*', noStore);
app.use('/api/orders/*', noStore);
app.use('/api/payments/*', noStore);
app.use('/api/webhooks/*', noStore);
app.use('/api/stock/*', noStore);
app.use('/api/warranties/*', noStore);
app.use('/api/admin/*', noStore);

// Public ZxStudio-compatible Release Notes Feed
app.options('/api/releases', (c: Context<HonoAppEnv>) => {
  return c.body(null, 204, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'public, max-age=300',
  });
});

app.get('/api/releases', (c: Context<HonoAppEnv>) => {
  return c.json(releasesFeed, 200, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'public, max-age=300',
  });
});

// Public Catalog (zero runtime DDL — reads pre-migrated D1 tables)
app.get('/api/catalog', async (c: Context<HonoAppEnv>) => {
  const productsRes = await c.env.DB.prepare(
    'SELECT * FROM products WHERE active = 1 ORDER BY sort_order ASC, created_at ASC'
  ).all<Record<string, unknown>>();

  const plansRes = await c.env.DB.prepare(
    `SELECT p.*,
      (SELECT COUNT(*) FROM stock_items s WHERE s.plan_id = p.id AND s.status = 'available') AS available_stock
     FROM plans p
     WHERE p.active = 1
     ORDER BY p.sort_order ASC, p.price_bdt ASC`
  ).all<Record<string, unknown>>();

  const plansByProduct = new Map<string, Array<Record<string, unknown>>>();
  for (const plan of plansRes.results || []) {
    const pid = String(plan.product_id);
    const list = plansByProduct.get(pid) || [];
    list.push({
      ...plan,
      effectiveStock:
        plan.delivery_type === 'invite_slot'
          ? Number(plan.manual_slot_quota || 0)
          : Number(plan.available_stock || 0),
    });
    plansByProduct.set(pid, list);
  }

  const products = (productsRes.results || []).map((product) => ({
    ...product,
    mediaUrl: resolveMediaUrl(String(product.media_path || ''), c.env.R2_MEDIA_PREFIX),
    plans: plansByProduct.get(String(product.id)) || [],
  }));

  const settingsMap = await readSettingsMap(c);
  const takaPulse = await getEffectiveTakaPulseConfig(c, settingsMap);
  const googleClientId = (settingsMap.google_client_id || c.env.GOOGLE_CLIENT_ID || '').trim();
  const decryptedSecret = await decryptSecret(
    settingsMap.google_client_secret_enc || '',
    c.env.SESSION_SECRET
  );
  const googleSecretConfigured = Boolean(
    decryptedSecret || String(c.env.GOOGLE_CLIENT_SECRET || '').trim()
  );

  const settings: Record<string, string | boolean> = {
    storeName: settingsMap.store_name || 'PassDesk',
    tagline: settingsMap.site_tagline || 'Verified AI, OTT & SaaS plans delivered fast.',
    logoUrl: settingsMap.logo_url || '',
    faviconUrl: settingsMap.favicon_url || '',
    siteUrl: settingsMap.site_url || '',
    detectedOrigin: getWorkerOrigin(c, settingsMap.site_url),
    currencySymbol: settingsMap.currency_symbol || '৳',
    bkashNumber: settingsMap.bkash_number || '',
    nagadNumber: settingsMap.nagad_number || '',
    rocketNumber: settingsMap.rocket_number || '',
    supportWhatsapp: settingsMap.support_whatsapp || '',
    supportEmail: settingsMap.support_email || '',
    takapulseConfigured: takaPulse.configured,
    googleLoginEnabled: settingsMap.google_login_enabled === 'true',
    googleClientId,
    googleSecretConfigured,
    googleConfigured: Boolean(googleClientId && googleSecretConfigured),
  };

  return c.json({ products, settings });
});

// Auth: register / login / me
app.post('/api/auth/register', async (c: Context<HonoAppEnv>) => {
  const body = await c.req.json<{ fullName?: string; email?: string; phone?: string; password?: string }>();
  const fullName = String(body.fullName || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const phone = String(body.phone || '').trim();
  const password = String(body.password || '');

  if (fullName.length < 2 || !email.includes('@') || password.length < 8) {
    return c.json({ error: 'Valid name, email, and password (8+ chars) are required.' }, 400);
  }

  const existing = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) {
    return c.json({ error: 'An account with this email already exists.' }, 409);
  }

  const id = `usr_${crypto.randomUUID()}`;
  const passwordHash = await hashPassword(password);

  await c.env.DB.prepare(
    "INSERT INTO users (id, email, phone, full_name, password_hash, role, wallet_balance_bdt) VALUES (?, ?, ?, ?, ?, 'buyer', 0)"
  )
    .bind(id, email, phone || null, fullName, passwordHash)
    .run();

  const token = await createSessionToken(
    { sub: id, role: 'buyer', email, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7 },
    c.env
  );

  return c.json({
    token,
    user: { id, email, fullName, phone: phone || null, role: 'buyer', walletBalanceBdt: 0, locale: 'en' },
  }, 201);
});

app.post('/api/auth/login', async (c: Context<HonoAppEnv>) => {
  const body = await c.req.json<{ email?: string; password?: string }>();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  const user = await c.env.DB.prepare(
    'SELECT id, email, full_name, phone, role, wallet_balance_bdt, locale, password_hash FROM users WHERE email = ?'
  )
    .bind(email)
    .first<{
      id: string;
      email: string;
      full_name: string;
      phone: string | null;
      role: 'buyer' | 'admin';
      wallet_balance_bdt: number;
      locale: 'en' | 'bn';
      password_hash: string;
    }>();

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  const token = await createSessionToken(
    { sub: user.id, role: user.role, email: user.email, exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7 },
    c.env
  );

  return c.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      phone: user.phone,
      role: user.role,
      walletBalanceBdt: user.wallet_balance_bdt,
      locale: user.locale,
    },
  });
});

app.get('/api/auth/me', async (c: Context<HonoAppEnv>) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);
  return c.json({ user });
});

app.post('/api/auth/logout', async (c: Context<HonoAppEnv>) => {
  const settingsMap = await readSettingsMap(c);
  const expectedOrigin = getWorkerOrigin(c, settingsMap.site_url);
  const reqOrigin = String(c.req.header('Origin') || '').trim();
  if (!c.req.header('Authorization') && reqOrigin && reqOrigin !== expectedOrigin) {
    return c.json({ error: 'Invalid request origin.' }, 403);
  }
  c.header(
    'Set-Cookie',
    serializeCookie(SESSION_COOKIE_NAME, '', { path: '/', maxAge: 0 })
  );
  return c.json({ ok: true });
});

async function createWorkerGoogleAuthUrl(c: Context<HonoAppEnv>) {
  const settingsMap = await readSettingsMap(c);
  const enabled = settingsMap.google_login_enabled === 'true';
  const clientId = (settingsMap.google_client_id || c.env.GOOGLE_CLIENT_ID || '').trim();
  const decryptedSecret = await decryptSecret(
    settingsMap.google_client_secret_enc || '',
    c.env.SESSION_SECRET
  );
  const clientSecret = decryptedSecret || String(c.env.GOOGLE_CLIENT_SECRET || '').trim();

  if (!enabled) {
    return { error: 'Google Login is currently disabled.', status: 403 as const };
  }
  if (!clientId || !clientSecret) {
    return {
      error: 'Google Login credentials have not been configured in Admin Settings yet.',
      status: 503 as const,
    };
  }

  const origin = getWorkerOrigin(c, settingsMap.site_url);
  const redirectUri = `${origin}/api/auth/google/callback`;

  const now = Date.now();
  for (const [k, v] of workerOAuthStates.entries()) {
    if (v.expiresAt <= now) workerOAuthStates.delete(k);
  }
  while (workerOAuthStates.size >= MAX_OAUTH_STATES) {
    const oldest = workerOAuthStates.keys().next().value;
    if (!oldest) break;
    workerOAuthStates.delete(oldest);
  }
  const state = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
  const nonce = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '');
  workerOAuthStates.set(state, {
    nonceHash: await sha256Hex(nonce),
    redirectUri,
    expiresAt: now + OAUTH_STATE_TTL_MS,
  });

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('prompt', 'select_account');

  return {
    url: authUrl.toString(),
    nonceCookie: serializeCookie(STATE_COOKIE_NAME, nonce, {
      path: '/api/auth/google/callback',
      maxAge: 600,
    }),
  };
}

app.get('/api/auth/google/url', async (c: Context<HonoAppEnv>) => {
  const result = await createWorkerGoogleAuthUrl(c);
  if ('error' in result) return c.json({ error: result.error }, result.status);
  c.header('Set-Cookie', result.nonceCookie);
  return c.json({ url: result.url });
});

app.get('/api/auth/google', async (c: Context<HonoAppEnv>) => {
  const result = await createWorkerGoogleAuthUrl(c);
  if ('error' in result) {
    return c.html(renderOAuthCallbackHtml(false, result.error), result.status);
  }
  c.header('Set-Cookie', result.nonceCookie);
  return c.redirect(result.url, 302);
});

const handleWorkerGoogleCallback = async (c: Context<HonoAppEnv>) => {
  const clearNonce = serializeCookie(STATE_COOKIE_NAME, '', {
    path: '/api/auth/google/callback',
    maxAge: 0,
  });
  c.header('Set-Cookie', clearNonce);

  const errorParam = c.req.query('error') || '';
  const code = (c.req.query('code') || '').trim();
  const state = (c.req.query('state') || '').trim();
  const cookies = parseCookies(c.req.header('Cookie'));
  const cookieNonce = cookies[STATE_COOKIE_NAME] || '';

  if (errorParam || !code) {
    return c.html(renderOAuthCallbackHtml(false, 'Google sign-in was cancelled.'), 400);
  }

  const entry = workerOAuthStates.get(state);
  workerOAuthStates.delete(state);
  if (!entry || entry.expiresAt <= Date.now() || !cookieNonce) {
    return c.html(renderOAuthCallbackHtml(false, 'Sign-in session expired. Please try again.'), 400);
  }
  const actualHash = await sha256Hex(cookieNonce);
  if (!(await timingSafeEqual(entry.nonceHash, actualHash))) {
    return c.html(renderOAuthCallbackHtml(false, 'Invalid sign-in state. Please try again.'), 400);
  }

  const settingsMap = await readSettingsMap(c);
  const clientId = (settingsMap.google_client_id || c.env.GOOGLE_CLIENT_ID || '').trim();
  const decryptedSecret = await decryptSecret(
    settingsMap.google_client_secret_enc || '',
    c.env.SESSION_SECRET
  );
  const clientSecret = decryptedSecret || String(c.env.GOOGLE_CLIENT_SECRET || '').trim();
  if (settingsMap.google_login_enabled !== 'true' || !clientId || !clientSecret) {
    return c.html(renderOAuthCallbackHtml(false, 'Google Login is not available right now.'), 400);
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: entry.redirectUri,
        grant_type: 'authorization_code',
      }).toString(),
      signal: AbortSignal.timeout(8000),
    });
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
    if (!tokenRes.ok || !tokenJson.access_token) {
      return c.html(renderOAuthCallbackHtml(false, 'Unable to verify Google sign-in code.'), 400);
    }

    const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      signal: AbortSignal.timeout(8000),
    });
    const profile = (await profileRes.json().catch(() => ({}))) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    const email = String(profile.email || '').trim().toLowerCase();
    if (!profileRes.ok || !email || !email.includes('@') || profile.email_verified === false) {
      return c.html(renderOAuthCallbackHtml(false, 'Your Google email could not be verified.'), 400);
    }

    let existing = await c.env.DB.prepare('SELECT id, email, role FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string; email: string; role: 'buyer' | 'admin' }>();

    if (!existing) {
      const id = `usr_${crypto.randomUUID()}`;
      const randomHash = await hashPassword(crypto.randomUUID() + crypto.randomUUID());
      const fullName = String(profile.name || email.split('@')[0]).trim().slice(0, 80);
      await c.env.DB.prepare(
        `INSERT INTO users (id, email, full_name, password_hash, role, wallet_balance_bdt, locale)
         VALUES (?, ?, ?, ?, 'buyer', 0, 'en')`
      )
        .bind(id, email, fullName, randomHash)
        .run();
      existing = { id, email, role: 'buyer' };
    }

    const sessionToken = await createSessionToken(
      {
        sub: existing.id,
        role: existing.role,
        email: existing.email,
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
      },
      c.env
    );
    c.header(
      'Set-Cookie',
      serializeCookie(SESSION_COOKIE_NAME, sessionToken, {
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      }),
      { append: true }
    );
    return c.html(renderOAuthCallbackHtml(true), 200);
  } catch {
    return c.html(renderOAuthCallbackHtml(false, 'Could not complete Google sign-in.'), 500);
  }
};

app.get('/api/auth/google/callback', handleWorkerGoogleCallback);
app.get('/api/auth/google/callback/', handleWorkerGoogleCallback);

app.get('/api/user/orders', async (c: Context<HonoAppEnv>) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Authentication required.' }, 401);
  const res = await c.env.DB.prepare(
    'SELECT * FROM orders WHERE user_id = ? OR buyer_email = ? ORDER BY created_at DESC'
  )
    .bind(user.id, user.email)
    .all();
  return c.json({ orders: res.results || [] });
});

// Checkout & Order creation (supports bKash / Nagad / Rocket TrxID and Wallet balance)
app.post('/api/orders', async (c: Context<HonoAppEnv>) => {
  const user = c.get('user');
  const body = await c.req.json<{
    planId?: string;
    buyerName?: string;
    buyerEmail?: string;
    buyerPhone?: string;
    inviteEmail?: string;
    paymentMethod?: 'bkash' | 'nagad' | 'rocket' | 'wallet';
    senderNumber?: string;
    trxId?: string;
    renewedFromOrderId?: string;
  }>();

  const plan = await c.env.DB.prepare(
    `SELECT p.*, pr.name AS product_name
     FROM plans p
     JOIN products pr ON pr.id = p.product_id
     WHERE p.id = ? AND p.active = 1 AND pr.active = 1`
  )
    .bind(String(body.planId || ''))
    .first<{
      id: string;
      product_id: string;
      product_name: string;
      label: string;
      duration_months: number;
      price_bdt: number;
      warranty_days: number;
      delivery_type: 'instant_stock' | 'invite_slot';
      manual_slot_quota: number;
    }>();

  if (!plan) return c.json({ error: 'Selected plan is unavailable.' }, 404);

  const method = body.paymentMethod;
  if (!method || !['bkash', 'nagad', 'rocket', 'wallet'].includes(method)) {
    return c.json({ error: 'Invalid payment method.' }, 400);
  }

  const buyerEmail = String(body.buyerEmail || user?.email || '').trim().toLowerCase();
  const buyerName = String(body.buyerName || user?.fullName || '').trim();
  const buyerPhone = String(body.buyerPhone || user?.phone || '').trim();
  if (!buyerEmail.includes('@') || buyerName.length < 2) {
    return c.json({ error: 'Buyer name and email are required.' }, 400);
  }

  const inviteEmail = plan.delivery_type === 'invite_slot' ? String(body.inviteEmail || buyerEmail).trim().toLowerCase() : null;
  if (plan.delivery_type === 'invite_slot' && (!inviteEmail || !inviteEmail.includes('@'))) {
    return c.json({ error: 'A valid personal Gmail/email is required for invite slots.' }, 400);
  }

  const trxId = method === 'wallet' ? `WLT${Date.now().toString().slice(-7)}` : String(body.trxId || '').trim().toUpperCase();
  if (method !== 'wallet' && (trxId.length < 6 || trxId.length > 24)) {
    return c.json({ error: 'Enter a valid Transaction ID (TrxID).' }, 400);
  }

  if (method !== 'wallet') {
    const dup = await c.env.DB.prepare('SELECT id FROM orders WHERE trx_id = ?').bind(trxId).first();
    if (dup) return c.json({ error: 'This TrxID has already been submitted.' }, 409);
  }

  const orderId = `ord_${crypto.randomUUID()}`;
  const orderNumber = `PD-${Math.floor(100000 + Math.random() * 899999)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + plan.duration_months * 30 * 86400_000).toISOString();
  const warrantyUntil = new Date(now.getTime() + plan.warranty_days * 86400_000).toISOString();

  let paymentStatus: 'pending_verification' | 'paid' = 'pending_verification';
  let fulfillmentStatus: 'awaiting_payment' | 'pending_invite' | 'active' = 'awaiting_payment';
  let deliveredStockId: string | null = null;
  let deliveredEmail: string | null = null;
  let deliveredSecret: string | null = null;
  let deliveredNotes: string | null = null;

  if (method === 'wallet') {
    if (!user) return c.json({ error: 'Sign in to pay with Wallet balance.' }, 401);
    const debit = await c.env.DB.prepare(
      'UPDATE users SET wallet_balance_bdt = wallet_balance_bdt - ?, updated_at = datetime(\'now\') WHERE id = ? AND wallet_balance_bdt >= ?'
    )
      .bind(plan.price_bdt, user.id, plan.price_bdt)
      .run();
    if (!debit.meta.changes) {
      return c.json({ error: 'Insufficient wallet balance.' }, 400);
    }
    paymentStatus = 'paid';
    if (plan.delivery_type === 'instant_stock') {
      const claimed = await c.env.DB.prepare(
        `UPDATE stock_items
         SET status = 'sold', order_id = ?, assigned_to_user_id = ?, sold_at = datetime('now')
         WHERE id = (SELECT id FROM stock_items WHERE plan_id = ? AND status = 'available' ORDER BY created_at ASC LIMIT 1)
         RETURNING id, payload_email, payload_secret, notes`
      )
        .bind(orderId, user.id, plan.id)
        .first<{ id: string; payload_email: string | null; payload_secret: string; notes: string | null }>();
      if (claimed) {
        fulfillmentStatus = 'active';
        deliveredStockId = claimed.id;
        deliveredEmail = claimed.payload_email;
        deliveredSecret = claimed.payload_secret;
        deliveredNotes = claimed.notes;
      } else {
        fulfillmentStatus = 'pending_invite';
      }
    } else {
      fulfillmentStatus = 'pending_invite';
    }
  }

  await c.env.DB.prepare(
    `INSERT INTO orders (
      id, order_number, user_id, buyer_name, buyer_email, buyer_phone,
      product_id, plan_id, product_name, plan_label, delivery_type, invite_email,
      amount_bdt, payment_method, sender_number, trx_id,
      payment_status, fulfillment_status,
      delivered_stock_id, delivered_email, delivered_secret, delivered_notes,
      warranty_until, expires_at, renewed_from_order_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      orderId,
      orderNumber,
      user?.id || null,
      buyerName,
      buyerEmail,
      buyerPhone,
      plan.product_id,
      plan.id,
      plan.product_name,
      plan.label,
      plan.delivery_type,
      inviteEmail,
      plan.price_bdt,
      method,
      String(body.senderNumber || '').trim() || null,
      trxId,
      paymentStatus,
      fulfillmentStatus,
      deliveredStockId,
      deliveredEmail,
      deliveredSecret,
      deliveredNotes,
      paymentStatus === 'paid' ? warrantyUntil : null,
      paymentStatus === 'paid' ? expiresAt : null,
      body.renewedFromOrderId || null
    )
    .run();

  await c.env.DB.prepare(
    `INSERT INTO transactions (id, user_id, order_id, type, method, amount_bdt, sender_number, trx_id, status, verified_at)
     VALUES (?, ?, ?, 'order_payment', ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      `txn_${crypto.randomUUID()}`,
      user?.id || null,
      orderId,
      method,
      plan.price_bdt,
      String(body.senderNumber || '').trim() || null,
      trxId,
      paymentStatus === 'paid' ? 'verified' : 'pending',
      paymentStatus === 'paid' ? new Date().toISOString() : null
    )
    .run();

  return c.json({ id: orderId, orderNumber, paymentStatus, fulfillmentStatus }, 201);
});

// Central TakaPulse Payment Gateway: create checkout session using dynamic D1 settings (env fallback if empty)
app.post('/api/payments/takapulse/create', async (c: Context<HonoAppEnv>) => {
  const user = c.get('user');
  const body = await c.req.json<{
    planId?: string;
    buyerName?: string;
    buyerEmail?: string;
    buyerPhone?: string;
    inviteEmail?: string;
    renewedFromOrderId?: string;
  }>();

  const plan = await c.env.DB.prepare(
    `SELECT p.*, pr.name AS product_name
     FROM plans p
     JOIN products pr ON pr.id = p.product_id
     WHERE p.id = ? AND p.active = 1 AND pr.active = 1`
  )
    .bind(String(body.planId || ''))
    .first<{
      id: string;
      product_id: string;
      product_name: string;
      label: string;
      duration_months: number;
      price_bdt: number;
      warranty_days: number;
      delivery_type: 'instant_stock' | 'invite_slot';
    }>();

  if (!plan) return c.json({ error: 'Selected plan is unavailable.' }, 404);

  const buyerEmail = String(body.buyerEmail || user?.email || '').trim().toLowerCase();
  const buyerName = String(body.buyerName || user?.fullName || '').trim();
  const buyerPhone = String(body.buyerPhone || user?.phone || '').trim();
  if (!buyerEmail.includes('@') || buyerName.length < 2 || buyerPhone.length < 8) {
    return c.json({ error: 'Name, email, and a valid mobile number are required.' }, 400);
  }

  const inviteEmail =
    plan.delivery_type === 'invite_slot'
      ? String(body.inviteEmail || buyerEmail).trim().toLowerCase()
      : null;
  if (plan.delivery_type === 'invite_slot' && (!inviteEmail || !inviteEmail.includes('@'))) {
    return c.json({ error: 'A valid personal email is required for Gmail invite plans.' }, 400);
  }

  const settingsMap = await readSettingsMap(c);
  const takaPulse = await getEffectiveTakaPulseConfig(c, settingsMap);
  if (!takaPulse.enabled) {
    return c.json(
      {
        error:
          'Online TakaPulse checkout is currently disabled. Please pay using bKash, Nagad, Rocket, or Wallet balance below.',
        gatewayConfigured: false,
      },
      503
    );
  }
  if (!takaPulse.baseUrl || !takaPulse.brandKey) {
    return c.json(
      {
        error:
          'TakaPulse gateway is not configured yet. Set the App Base URL and Brand Key in Admin Settings.',
        gatewayConfigured: false,
      },
      503
    );
  }

  const checkedUrl = normalizeAndValidateTakaPulseUrl(takaPulse.baseUrl);
  if (!checkedUrl.ok || !checkedUrl.url) {
    return c.json({ error: 'Invalid TakaPulse App Base URL configuration.' }, 500);
  }

  const orderId = `ord_${crypto.randomUUID()}`;
  const orderNumber = `PD-${Math.floor(100000 + Math.random() * 899999)}`;
  const appOrigin = getWorkerOrigin(c, settingsMap.site_url);

  let gatewayData: Record<string, unknown> = {};
  try {
    const gatewayRes = await fetch(`${checkedUrl.url}/api/v1/payment/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${takaPulse.brandKey}`,
        'X-API-Key': takaPulse.brandKey,
        'X-Brand-Key': takaPulse.brandKey,
      },
      body: JSON.stringify({
        order_id: orderId,
        order_number: orderNumber,
        amount: plan.price_bdt,
        currency: 'BDT',
        customer_name: buyerName,
        customer_email: buyerEmail,
        customer_phone: buyerPhone,
        product_name: `${plan.product_name} (${plan.label})`,
        success_url: `${appOrigin}/orders?order=${encodeURIComponent(orderNumber)}`,
        cancel_url: `${appOrigin}/pay?plan=${encodeURIComponent(plan.id)}`,
        webhook_url: `${appOrigin}/api/webhooks/takapulse`,
        metadata: {
          plan_id: plan.id,
          delivery_type: plan.delivery_type,
          invite_email: inviteEmail,
        },
      }),
      signal: AbortSignal.timeout(10000),
    });

    gatewayData = (await gatewayRes.json().catch(() => ({}))) as Record<string, unknown>;
    if (!gatewayRes.ok) {
      const errMsg =
        typeof gatewayData.message === 'string'
          ? gatewayData.message
          : typeof gatewayData.error === 'string'
          ? gatewayData.error
          : 'TakaPulse gateway rejected the payment request.';
      return c.json({ error: errMsg }, 502);
    }
  } catch {
    return c.json({ error: 'Could not reach TakaPulse gateway. Please try again.' }, 502);
  }

  const rawPaymentUrl = String(
    gatewayData.payment_url || gatewayData.checkout_url || gatewayData.url || ''
  ).trim();
  let safePaymentUrl: string | null = null;
  if (rawPaymentUrl) {
    try {
      const u = new URL(rawPaymentUrl);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        safePaymentUrl = u.toString();
      }
    } catch {
      safePaymentUrl = null;
    }
  }

  const gatewayRef = String(
    gatewayData.transaction_id || gatewayData.payment_id || gatewayData.invoice_id || orderNumber
  ).slice(0, 24);

  await c.env.DB.prepare(
    `INSERT INTO orders (
      id, order_number, user_id, buyer_name, buyer_email, buyer_phone,
      product_id, plan_id, product_name, plan_label, delivery_type, invite_email,
      amount_bdt, payment_method, sender_number, trx_id,
      payment_status, fulfillment_status, renewed_from_order_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'takapulse', ?, ?, 'pending_verification', 'awaiting_payment', ?)`
  )
    .bind(
      orderId,
      orderNumber,
      user?.id || null,
      buyerName,
      buyerEmail,
      buyerPhone,
      plan.product_id,
      plan.id,
      plan.product_name,
      plan.label,
      plan.delivery_type,
      inviteEmail,
      plan.price_bdt,
      buyerPhone,
      gatewayRef,
      body.renewedFromOrderId || null
    )
    .run();

  await c.env.DB.prepare(
    `INSERT INTO transactions (id, user_id, order_id, type, method, amount_bdt, sender_number, trx_id, status)
     VALUES (?, ?, ?, 'order_payment', 'takapulse', ?, ?, ?, 'pending')`
  )
    .bind(`txn_${crypto.randomUUID()}`, user?.id || null, orderId, plan.price_bdt, buyerPhone, gatewayRef)
    .run();

  return c.json(
    {
      id: orderId,
      orderNumber,
      paymentUrl: safePaymentUrl,
      gatewayReference: gatewayRef,
      gatewayConfigured: true,
    },
    201
  );
});

// TakaPulse Webhook callback (reads takapulse_brand_key dynamically from D1 settings, env fallback if empty)
const handleTakaPulseWebhook = async (c: Context<HonoAppEnv>) => {
  const takaPulse = await getEffectiveTakaPulseConfig(c);
  const expectedKey = takaPulse.brandKey;
  if (!expectedKey) {
    return c.json({ error: 'TakaPulse webhook Brand Key is not configured.' }, 503);
  }
  const provided =
    (c.req.header('X-Brand-Key') || '').trim() ||
    (c.req.header('X-API-Key') || '').trim() ||
    (c.req.header('API-KEY') || '').trim() ||
    (c.req.header('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (!provided || !(await timingSafeEqual(provided, expectedKey))) {
    return c.json({ error: 'Unauthorized webhook request.' }, 401);
  }

  const body = await c.req.json<{
    order_id?: string;
    order_number?: string;
    status?: string;
    trx_id?: string;
  }>();
  const order = await c.env.DB.prepare(
    'SELECT id, user_id, plan_id, delivery_type, payment_status FROM orders WHERE id = ? OR order_number = ?'
  )
    .bind(String(body.order_id || ''), String(body.order_number || ''))
    .first<{
      id: string;
      user_id: string | null;
      plan_id: string;
      delivery_type: 'instant_stock' | 'invite_slot';
      payment_status: string;
    }>();

  if (!order) return c.json({ error: 'Order not found.' }, 404);

  const status = String(body.status || '').toLowerCase();
  if ((status === 'paid' || status === 'completed' || status === 'success') && order.payment_status !== 'paid') {
    const plan = await c.env.DB.prepare('SELECT duration_months, warranty_days FROM plans WHERE id = ?')
      .bind(order.plan_id)
      .first<{ duration_months: number; warranty_days: number }>();
    const now = Date.now();
    const expiresAt = new Date(now + (plan?.duration_months || 1) * 30 * 86400_000).toISOString();
    const warrantyUntil = new Date(now + (plan?.warranty_days || 30) * 86400_000).toISOString();

    if (order.delivery_type === 'instant_stock') {
      const claimed = await c.env.DB.prepare(
        `UPDATE stock_items
         SET status = 'sold', order_id = ?, assigned_to_user_id = ?, sold_at = datetime('now')
         WHERE id = (SELECT id FROM stock_items WHERE plan_id = ? AND status = 'available' ORDER BY created_at ASC LIMIT 1)
         RETURNING id, payload_email, payload_secret, notes`
      )
        .bind(order.id, order.user_id, order.plan_id)
        .first<{ id: string; payload_email: string | null; payload_secret: string; notes: string | null }>();

      await c.env.DB.prepare(
        `UPDATE orders
         SET payment_status = 'paid', fulfillment_status = ?,
             delivered_stock_id = ?, delivered_email = ?, delivered_secret = ?, delivered_notes = ?,
             expires_at = ?, warranty_until = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(
          claimed ? 'active' : 'pending_invite',
          claimed?.id || null,
          claimed?.payload_email || null,
          claimed?.payload_secret || null,
          claimed?.notes || null,
          expiresAt,
          warrantyUntil,
          order.id
        )
        .run();
    } else {
      await c.env.DB.prepare(
        `UPDATE orders
         SET payment_status = 'paid', fulfillment_status = 'pending_invite',
             expires_at = ?, warranty_until = ?, updated_at = datetime('now')
         WHERE id = ?`
      )
        .bind(expiresAt, warrantyUntil, order.id)
        .run();
    }

    await c.env.DB.prepare(
      "UPDATE transactions SET status = 'verified', verified_at = datetime('now') WHERE order_id = ?"
    )
      .bind(order.id)
      .run();
  } else if (status === 'failed' || status === 'cancelled' || status === 'rejected') {
    await c.env.DB.prepare(
      "UPDATE orders SET payment_status = 'rejected', fulfillment_status = 'cancelled', updated_at = datetime('now') WHERE id = ?"
    )
      .bind(order.id)
      .run();
  }

  return c.json({ ok: true });
};

app.post('/api/webhooks/takapulse', handleTakaPulseWebhook);
app.post('/api/payments/takapulse/webhook', handleTakaPulseWebhook);

// Admin middleware: requires verified admin session
const requireAdmin: MiddlewareHandler<HonoAppEnv> = async (c, next) => {
  const user = c.get('user');
  if (!user || user.role !== 'admin') {
    return c.json({ error: 'Admin access required.' }, 403);
  }
  await next();
};

app.post('/api/admin/orders/:id/approve', requireAdmin, async (c: Context<HonoAppEnv>) => {
  const id = c.req.param('id');
  const order = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<{
    id: string;
    user_id: string | null;
    plan_id: string;
    delivery_type: 'instant_stock' | 'invite_slot';
    payment_status: string;
  }>();
  if (!order) return c.json({ error: 'Order not found.' }, 404);

  const plan = await c.env.DB.prepare('SELECT duration_months, warranty_days FROM plans WHERE id = ?')
    .bind(order.plan_id)
    .first<{ duration_months: number; warranty_days: number }>();

  const now = Date.now();
  const expiresAt = new Date(now + (plan?.duration_months || 1) * 30 * 86400_000).toISOString();
  const warrantyUntil = new Date(now + (plan?.warranty_days || 30) * 86400_000).toISOString();

  if (order.delivery_type === 'instant_stock') {
    const claimed = await c.env.DB.prepare(
      `UPDATE stock_items
       SET status = 'sold', order_id = ?, assigned_to_user_id = ?, sold_at = datetime('now')
       WHERE id = (SELECT id FROM stock_items WHERE plan_id = ? AND status = 'available' ORDER BY created_at ASC LIMIT 1)
       RETURNING id, payload_email, payload_secret, notes`
    )
      .bind(order.id, order.user_id, order.plan_id)
      .first<{ id: string; payload_email: string | null; payload_secret: string; notes: string | null }>();

    if (!claimed) {
      return c.json({ error: 'No available stock left for this plan. Add stock in the Vault first.' }, 409);
    }

    await c.env.DB.prepare(
      `UPDATE orders
       SET payment_status = 'paid', fulfillment_status = 'active',
           delivered_stock_id = ?, delivered_email = ?, delivered_secret = ?, delivered_notes = ?,
           expires_at = ?, warranty_until = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(claimed.id, claimed.payload_email, claimed.payload_secret, claimed.notes, expiresAt, warrantyUntil, order.id)
      .run();
  } else {
    await c.env.DB.prepare(
      `UPDATE orders
       SET payment_status = 'paid', fulfillment_status = 'pending_invite',
           expires_at = ?, warranty_until = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
      .bind(expiresAt, warrantyUntil, order.id)
      .run();
  }

  await c.env.DB.prepare(
    "UPDATE transactions SET status = 'verified', verified_at = datetime('now') WHERE order_id = ?"
  )
    .bind(order.id)
    .run();

  return c.json({ ok: true });
});

app.post('/api/admin/stock/bulk', requireAdmin, async (c: Context<HonoAppEnv>) => {
  const body = await c.req.json<{
    planId?: string;
    itemType?: 'credential' | 'license_key' | 'invite_slot';
    entries?: Array<{ email?: string; secret: string; notes?: string }>;
  }>();
  const plan = await c.env.DB.prepare('SELECT id, product_id FROM plans WHERE id = ?')
    .bind(String(body.planId || ''))
    .first<{ id: string; product_id: string }>();
  if (!plan || !Array.isArray(body.entries) || body.entries.length === 0) {
    return c.json({ error: 'Valid plan and at least one stock entry are required.' }, 400);
  }

  const stmt = c.env.DB.prepare(
    `INSERT INTO stock_items (id, plan_id, product_id, item_type, payload_email, payload_secret, notes, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'available')`
  );

  const batch = body.entries
    .filter((entry) => entry && String(entry.secret || '').trim().length > 0)
    .map((entry) =>
      stmt.bind(
        `stk_${crypto.randomUUID()}`,
        plan.id,
        plan.product_id,
        body.itemType || 'credential',
        entry.email ? String(entry.email).trim() : null,
        String(entry.secret).trim(),
        entry.notes ? String(entry.notes).trim() : null
      )
    );

  await c.env.DB.batch(batch);
  return c.json({ inserted: batch.length }, 201);
});

app.post('/api/admin/branding/upload', requireAdmin, async (c: Context<HonoAppEnv>) => {
  const body = await c.req.json<{ target?: string; dataUrl?: string }>();
  const target = body.target === 'favicon' ? 'favicon' : 'logo';
  const dataUrl = String(body.dataUrl || '').trim();
  const maxBytes = target === 'favicon' ? 128 * 1024 : 512 * 1024;
  const match = dataUrl.match(
    /^data:(image\/(?:png|jpeg|webp|x-icon|vnd\.microsoft\.icon|svg\+xml));base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    return c.json({ error: 'Upload a valid PNG, JPG, WebP, ICO, or SVG image.' }, 400);
  }
  const mime = match[1];
  const base64 = match[2];
  const approxBytes = Math.floor((base64.length * 3) / 4);
  if (approxBytes <= 0 || approxBytes > maxBytes) {
    return c.json({ error: `Image must be under ${Math.round(maxBytes / 1024)} KB.` }, 400);
  }
  if (mime === 'image/svg+xml') {
    const decoded = atob(base64);
    if (/<script|on\w+\s*=|javascript:|<foreignobject|<iframe/i.test(decoded)) {
      return c.json({ error: 'SVG contains unsupported active content.' }, 400);
    }
  }
  const normalized = `data:${mime};base64,${base64}`;
  await writeSetting(c, target === 'logo' ? 'logo_url' : 'favicon_url', normalized);
  return c.json({ target, url: normalized });
});

app.get('/api/admin/payment-settings', requireAdmin, async (c: Context<HonoAppEnv>) => {
  const settingsMap = await readSettingsMap(c);
  const takaPulse = await getEffectiveTakaPulseConfig(c, settingsMap);
  return c.json({
    takapulse_enabled: takaPulse.takapulseEnabled,
    takapulse_base_url: takaPulse.d1BaseUrl,
    has_brand_key: takaPulse.hasBrandKey,
    env_fallback_active: Boolean(
      !takaPulse.d1BaseUrl && !takaPulse.hasBrandKey && takaPulse.baseUrl && takaPulse.brandKey
    ),
    webhook_url: `${getWorkerOrigin(c, settingsMap.site_url)}/api/webhooks/takapulse`,
  });
});

app.post('/api/admin/payment-settings', requireAdmin, async (c: Context<HonoAppEnv>) => {
  const body = await c.req.json<{
    takapulse_enabled?: unknown;
    takapulse_base_url?: unknown;
    takapulse_brand_key?: unknown;
  }>();

  const rawEnabled = body.takapulse_enabled;
  const enabledStr: '1' | '0' =
    rawEnabled === '1' || rawEnabled === true || rawEnabled === 1 ? '1' : '0';

  const rawBaseUrl = typeof body.takapulse_base_url === 'string' ? body.takapulse_base_url : '';
  const urlCheck = normalizeAndValidateTakaPulseUrl(rawBaseUrl);
  if (!urlCheck.ok) {
    return c.json({ error: urlCheck.error }, 400);
  }

  const newBrandKey =
    typeof body.takapulse_brand_key === 'string' ? body.takapulse_brand_key.trim() : '';

  const currentMap = await readSettingsMap(c);
  const currentConfig = await getEffectiveTakaPulseConfig(c, currentMap);
  const effectiveUrl = urlCheck.url || String(c.env.PAYMENT_GATEWAY_URL || '').trim();
  const effectiveHasKey = Boolean(
    newBrandKey || currentConfig.hasBrandKey || String(c.env.PAYMENT_GATEWAY_API_KEY || '').trim()
  );

  if (enabledStr === '1' && !effectiveUrl) {
    return c.json({ error: 'App Base URL is required to enable TakaPulse.' }, 400);
  }
  if (enabledStr === '1' && !effectiveHasKey) {
    return c.json({ error: 'Brand Key is required to enable TakaPulse.' }, 400);
  }

  await writeSetting(c, 'takapulse_enabled', enabledStr);
  await writeSetting(c, 'takapulse_base_url', urlCheck.url);

  if (newBrandKey.length > 0) {
    const valueToStore = String(c.env.SESSION_SECRET || '').trim()
      ? await encryptSecret(newBrandKey, c.env.SESSION_SECRET)
      : newBrandKey;
    await writeSetting(c, 'takapulse_brand_key', valueToStore);
  }

  const updatedConfig = await getEffectiveTakaPulseConfig(c);
  return c.json({
    ok: true,
    takapulse_enabled: updatedConfig.takapulseEnabled,
    takapulse_base_url: updatedConfig.d1BaseUrl,
    has_brand_key: updatedConfig.hasBrandKey,
    env_fallback_active: Boolean(
      !updatedConfig.d1BaseUrl &&
        !updatedConfig.hasBrandKey &&
        updatedConfig.baseUrl &&
        updatedConfig.brandKey
    ),
    webhook_url: `${getWorkerOrigin(c, currentMap.site_url)}/api/webhooks/takapulse`,
  });
});

app.get('/api/admin/settings', requireAdmin, async (c: Context<HonoAppEnv>) => {
  const settingsMap = await readSettingsMap(c);
  const takaPulse = await getEffectiveTakaPulseConfig(c, settingsMap);
  const googleClientId = (settingsMap.google_client_id || c.env.GOOGLE_CLIENT_ID || '').trim();
  const decryptedSecret = await decryptSecret(
    settingsMap.google_client_secret_enc || '',
    c.env.SESSION_SECRET
  );
  const googleSecretConfigured = Boolean(
    decryptedSecret || String(c.env.GOOGLE_CLIENT_SECRET || '').trim()
  );
  return c.json({
    settings: {
      storeName: settingsMap.store_name || 'PassDesk',
      tagline: settingsMap.site_tagline || 'Verified AI, OTT & SaaS plans delivered fast.',
      logoUrl: settingsMap.logo_url || '',
      faviconUrl: settingsMap.favicon_url || '',
      siteUrl: settingsMap.site_url || '',
      detectedOrigin: getWorkerOrigin(c, settingsMap.site_url),
      currencySymbol: settingsMap.currency_symbol || '৳',
      bkashNumber: settingsMap.bkash_number || '',
      nagadNumber: settingsMap.nagad_number || '',
      rocketNumber: settingsMap.rocket_number || '',
      supportWhatsapp: settingsMap.support_whatsapp || '',
      supportEmail: settingsMap.support_email || '',
      takapulseConfigured: takaPulse.configured,
      googleLoginEnabled: settingsMap.google_login_enabled === 'true',
      googleClientId,
      googleSecretConfigured,
      googleConfigured: Boolean(googleClientId && googleSecretConfigured),
    },
  });
});

app.patch('/api/admin/settings', requireAdmin, async (c: Context<HonoAppEnv>) => {
  const body = await c.req.json<Record<string, unknown>>();
  if (typeof body.storeName === 'string' && body.storeName.trim()) {
    await writeSetting(c, 'store_name', body.storeName.trim().slice(0, 60));
  }
  if (typeof body.tagline === 'string') {
    await writeSetting(c, 'site_tagline', body.tagline.trim().slice(0, 140));
  }
  if (typeof body.logoUrl === 'string' && isSafeBrandingAsset(body.logoUrl)) {
    await writeSetting(c, 'logo_url', body.logoUrl.trim());
  }
  if (typeof body.faviconUrl === 'string' && isSafeBrandingAsset(body.faviconUrl)) {
    await writeSetting(c, 'favicon_url', body.faviconUrl.trim());
  }
  if (typeof body.siteUrl === 'string') {
    const trimmed = body.siteUrl.trim();
    if (!trimmed) {
      await writeSetting(c, 'site_url', '');
    } else {
      const parsed = parseSafeOrigin(trimmed);
      if (!parsed) return c.json({ error: 'Enter a valid http:// or https:// site URL.' }, 400);
      await writeSetting(c, 'site_url', parsed);
    }
  }
  if (typeof body.bkashNumber === 'string' && body.bkashNumber.trim()) {
    await writeSetting(c, 'bkash_number', body.bkashNumber.trim());
  }
  if (typeof body.nagadNumber === 'string' && body.nagadNumber.trim()) {
    await writeSetting(c, 'nagad_number', body.nagadNumber.trim());
  }
  if (typeof body.rocketNumber === 'string' && body.rocketNumber.trim()) {
    await writeSetting(c, 'rocket_number', body.rocketNumber.trim());
  }
  if (typeof body.supportWhatsapp === 'string') {
    await writeSetting(c, 'support_whatsapp', body.supportWhatsapp.trim());
  }
  if (typeof body.supportEmail === 'string') {
    await writeSetting(c, 'support_email', body.supportEmail.trim());
  }
  if (typeof body.googleLoginEnabled === 'boolean') {
    await writeSetting(c, 'google_login_enabled', body.googleLoginEnabled ? 'true' : 'false');
  }
  if (typeof body.googleClientId === 'string') {
    await writeSetting(c, 'google_client_id', body.googleClientId.trim().slice(0, 200));
  }
  if (body.clearGoogleSecret === true) {
    await writeSetting(c, 'google_client_secret_enc', '');
  } else if (typeof body.googleClientSecret === 'string' && body.googleClientSecret.trim()) {
    const encrypted = await encryptSecret(body.googleClientSecret.trim(), c.env.SESSION_SECRET);
    await writeSetting(c, 'google_client_secret_enc', encrypted);
  }
  return c.json({ ok: true });
});

// Admin-only release update check (proxies Master Control Panel safely)
function parseSafeBaseUrl(raw?: string): string | null {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
}

app.get('/api/admin/check-update', requireAdmin, async (c: Context<HonoAppEnv>) => {
  const currentVersion = String(c.env.APP_VERSION || '1.0.0').trim() || '1.0.0';
  const slug = String(c.env.PACKAGE_SLUG || '').trim();
  const masterBaseUrl = parseSafeBaseUrl(c.env.MASTER_PANEL_URL);
  const canTrigger = Boolean(masterBaseUrl && String(c.env.DEPLOYMENT_UPDATE_TOKEN || '').trim());

  if (!masterBaseUrl || !slug) {
    return c.json({
      update_available: false,
      current_version: currentVersion,
      latest_version: currentVersion,
      release_notes: '',
      can_trigger: false,
    });
  }

  try {
    const versionUrl = `${masterBaseUrl}/api/public/version?slug=${encodeURIComponent(slug)}&current=${encodeURIComponent(currentVersion)}`;
    const upstream = await fetch(versionUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });

    if (!upstream.ok) {
      return c.json({
        update_available: false,
        current_version: currentVersion,
        latest_version: currentVersion,
        release_notes: '',
        can_trigger: canTrigger,
      });
    }

    const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    const latestVersion = String(data.latest_version || data.latestVersion || data.version || currentVersion).trim();
    const updateAvailable =
      Boolean(data.update_available ?? data.updateAvailable) ||
      (latestVersion.length > 0 && latestVersion !== currentVersion);
    const releaseNotes = String(data.release_notes || data.releaseNotes || data.notes || '').trim().slice(0, 400);

    return c.json({
      update_available: updateAvailable,
      current_version: currentVersion,
      latest_version: latestVersion || currentVersion,
      release_notes: releaseNotes,
      can_trigger: canTrigger,
    });
  } catch {
    return c.json({
      update_available: false,
      current_version: currentVersion,
      latest_version: currentVersion,
      release_notes: '',
      can_trigger: canTrigger,
    });
  }
});

app.post('/api/admin/trigger-update', requireAdmin, async (c: Context<HonoAppEnv>) => {
  const currentVersion = String(c.env.APP_VERSION || '1.0.0').trim() || '1.0.0';
  const slug = String(c.env.PACKAGE_SLUG || '').trim();
  const masterBaseUrl = parseSafeBaseUrl(c.env.MASTER_PANEL_URL);
  const updateToken = String(c.env.DEPLOYMENT_UPDATE_TOKEN || '').trim();

  if (!masterBaseUrl || !updateToken) {
    return c.json({ error: 'Automatic updates are not available for this site yet.' }, 503);
  }

  let requestedVersion = '';
  try {
    const body = (await c.req.json().catch(() => ({}))) as { target_version?: unknown };
    if (typeof body?.target_version === 'string') {
      requestedVersion = body.target_version.trim().slice(0, 32);
    }
  } catch {
    requestedVersion = '';
  }

  try {
    const upstream = await fetch(`${masterBaseUrl}/api/client/request-update`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${updateToken}`,
        'X-Update-Token': updateToken,
      },
      body: JSON.stringify({
        slug,
        current_version: currentVersion,
        target_version: requestedVersion || undefined,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!upstream.ok) {
      return c.json({ error: 'Could not start the update right now. Please try again shortly.' }, 502);
    }

    return c.json({
      ok: true,
      status: 'updating',
      message: 'Updating your site... Your data stays completely safe.',
    });
  } catch {
    return c.json({ error: 'Could not start the update right now. Please try again shortly.' }, 502);
  }
});

export default app;

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const R2_MEDIA_PREFIX = (process.env.R2_MEDIA_PREFIX || '').trim().replace(/\/+$/, '');

type Role = 'buyer' | 'admin';
type Locale = 'en' | 'bn';
type Category = 'ai' | 'ott' | 'saas' | 'license';
type DeliveryType = 'instant_stock' | 'invite_slot';
type PaymentMethod = 'takapulse' | 'bkash' | 'nagad' | 'rocket' | 'wallet';

interface UserRecord {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  avatarUrl?: string | null;
  passwordHash: string;
  role: Role;
  walletBalanceBdt: number;
  locale: Locale;
  createdAt: string;
}

interface ProductRecord {
  id: string;
  slug: string;
  category: Category;
  name: string;
  tagline: string;
  description: string;
  deliveryType: DeliveryType;
  warrantyLabel: string;
  warrantyDays: number;
  mediaPath: string;
  featured: boolean;
  active: boolean;
  sortOrder: number;
  instructionsEn: string;
  instructionsBn: string;
}

interface PlanRecord {
  id: string;
  productId: string;
  label: string;
  durationMonths: number;
  durationLabel: string;
  priceBdt: number;
  comparePriceBdt: number | null;
  warrantyDays: number;
  deliveryType: DeliveryType;
  manualSlotQuota: number;
  active: boolean;
  sortOrder: number;
}

interface StockRecord {
  id: string;
  planId: string;
  productId: string;
  itemType: 'credential' | 'license_key' | 'invite_slot';
  payloadEmail: string | null;
  payloadSecret: string;
  notes: string | null;
  status: 'available' | 'reserved' | 'sold' | 'defective';
  orderId: string | null;
  assignedToUserId: string | null;
  soldAt: string | null;
  createdAt: string;
}

interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string | null;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  productId: string;
  planId: string;
  productName: string;
  planLabel: string;
  deliveryType: DeliveryType;
  inviteEmail: string | null;
  amountBdt: number;
  discountBdt?: number;
  couponCode?: string | null;
  bundleId?: string | null;
  paymentMethod: PaymentMethod;
  senderNumber: string | null;
  trxId: string | null;
  paymentStatus: 'pending_verification' | 'paid' | 'rejected';
  fulfillmentStatus:
    | 'awaiting_payment'
    | 'pending_invite'
    | 'active'
    | 'expired'
    | 'replaced'
    | 'cancelled';
  deliveredStockId: string | null;
  deliveredEmail: string | null;
  deliveredSecret: string | null;
  deliveredNotes: string | null;
  warrantyUntil: string | null;
  expiresAt: string | null;
  renewedFromOrderId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TransactionRecord {
  id: string;
  userId: string | null;
  orderId: string | null;
  buyerEmail: string | null;
  type: 'order_payment' | 'wallet_topup' | 'refund';
  method: PaymentMethod;
  amountBdt: number;
  senderNumber: string | null;
  trxId: string | null;
  status: 'pending' | 'verified' | 'rejected';
  createdAt: string;
  verifiedAt: string | null;
}

type WarrantyIssueType =
  | 'invite_not_received'
  | 'login_issue'
  | 'plan_ended_early'
  | 'profile_pin_issue'
  | 'key_error'
  | 'other';

interface BundleRecord {
  id: string;
  name: string;
  tagline: string;
  badgeLabel: string;
  accent: 'indigo' | 'violet';
  items: string[];
  primaryPlanId: string;
  originalPriceBdt: number;
  bundlePriceBdt: number;
  savingsBdt: number;
  active: boolean;
}

interface CouponRecord {
  id: string;
  code: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  minOrderBdt: number;
  expiresAt: string | null;
  usedCount: number;
  active: boolean;
  createdAt: string;
}

interface StockAlertRecord {
  id: string;
  productId: string;
  planId: string | null;
  email: string;
  productName: string;
  planLabel: string;
  status: 'waiting' | 'notified';
  createdAt: string;
}

interface WarrantyClaimRecord {
  id: string;
  orderId: string;
  userId: string | null;
  buyerEmail: string;
  issueType: WarrantyIssueType;
  reason: string;
  status: 'open' | 'replaced' | 'resolved' | 'declined';
  resolutionNote: string | null;
  replacementStockId: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

interface AuthSessionPayload {
  sub: string;
  role: Role;
  email: string;
  exp: number;
}

interface AuthedRequest extends Request {
  auth?: AuthSessionPayload | null;
  authViaCookie?: boolean;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signToken(payload: AuthSessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('hex');
  return `${body}.${sig}`;
}

function verifyToken(token: string): AuthSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthSessionPayload;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function resolveMediaUrl(mediaPath: string): string {
  const trimmed = (mediaPath || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  const clean = trimmed.replace(/^\/+/, '');
  if (R2_MEDIA_PREFIX) return `${R2_MEDIA_PREFIX}/${clean}`;
  return `/src/assets/images/${clean}`;
}

function daysFromNowIso(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

// =====================================================================
// Web Crypto AES-GCM encryption at rest & OAuth CSRF state helpers
// =====================================================================
const STATE_COOKIE_NAME = 'pd_oauth_state_nonce';
const SESSION_COOKIE_NAME = 'pd_session';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const MAX_OAUTH_STATES = 1000;

interface PendingOAuthState {
  nonceHash: string;
  redirectUri: string;
  expiresAt: number;
}

const oauthStore = globalThis as typeof globalThis & {
  __pdOAuthStates?: Map<string, PendingOAuthState>;
};
const pendingOAuthStates = (oauthStore.__pdOAuthStates ??= new Map());

async function deriveAesKey(): Promise<CryptoKey> {
  const keyMaterial = await crypto.webcrypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(SESSION_SECRET)
  );
  return crypto.webcrypto.subtle.importKey('raw', keyMaterial, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

async function encryptSecret(plaintext: string): Promise<string> {
  const clean = plaintext.trim();
  if (!clean) return '';
  const iv = crypto.randomBytes(12);
  const key = await deriveAesKey();
  const encrypted = await crypto.webcrypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(clean)
  );
  return `enc:v1:${iv.toString('hex')}:${Buffer.from(encrypted).toString('hex')}`;
}

async function decryptSecret(stored: string): Promise<string> {
  const clean = (stored || '').trim();
  if (!clean || !clean.startsWith('enc:v1:')) return '';
  const parts = clean.split(':');
  if (parts.length !== 4) return '';
  try {
    const iv = Buffer.from(parts[2], 'hex');
    const cipher = Buffer.from(parts[3], 'hex');
    const key = await deriveAesKey();
    const decrypted = await crypto.webcrypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipher
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return '';
  }
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setCookieHeader(
  res: Response,
  name: string,
  value: string,
  options: { path?: string; maxAge?: number } = {}
) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path || '/'}`,
    `Max-Age=${typeof options.maxAge === 'number' ? Math.max(0, Math.floor(options.maxAge)) : 0}`,
    'HttpOnly',
    'Secure',
    'SameSite=None',
  ];
  res.append('Set-Cookie', parts.join('; '));
}

function createOAuthState(redirectUri: string): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingOAuthStates.entries()) {
    if (entry.expiresAt <= now) pendingOAuthStates.delete(key);
  }
  while (pendingOAuthStates.size >= MAX_OAUTH_STATES) {
    const oldest = pendingOAuthStates.keys().next().value;
    if (!oldest) break;
    pendingOAuthStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingOAuthStates.set(state, {
    nonceHash: sha256Hex(nonce),
    redirectUri,
    expiresAt: now + OAUTH_STATE_TTL_MS,
  });
  return { state, nonce };
}

function consumeOAuthState(incomingState: string | undefined, cookieNonce: string | undefined): string | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingOAuthStates.get(incomingState);
  if (!entry) return null;
  pendingOAuthStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return null;
  const expected = Buffer.from(entry.nonceHash, 'utf8');
  const actual = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return null;
  }
  return entry.redirectUri;
}

function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Sign-in could not be completed.' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Google sign-in complete. This window will close automatically.'
    : 'Google sign-in could not be completed. You can close this window and try again.';
  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Sign In</title></head>
  <body style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;padding:16px;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        try {
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(msg, window.location.origin);
            window.close();
            return;
          }
        } catch (e) {}
        window.location.href = msg.type === 'OAUTH_AUTH_SUCCESS' ? '/account?oauth=success' : '/account?oauth=error';
      })();
    </script>
    <p style="font-size:14px;">${statusText}</p>
  </body>
</html>`;
}

function parseSafeSiteUrl(raw: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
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

function isSafeBrandingAssetUrl(raw: string): boolean {
  const clean = (raw || '').trim();
  if (!clean) return true;
  if (clean.startsWith('https://') || clean.startsWith('http://') || clean.startsWith('/')) {
    return true;
  }
  return /^data:image\/(png|jpeg|webp|x-icon|vnd\.microsoft\.icon|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(
    clean
  );
}

function validateBrandingDataUrl(
  dataUrl: string,
  maxBytes: number
): { ok: true; mime: string; ext: string; normalized: string } | { ok: false; error: string } {
  const match = dataUrl
    .trim()
    .match(/^data:(image\/(?:png|jpeg|webp|x-icon|vnd\.microsoft\.icon|svg\+xml));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return { ok: false, error: 'Upload a valid PNG, JPG, WebP, ICO, or SVG image.' };
  }
  const mime = match[1];
  const base64 = match[2];
  const approxBytes = Math.floor((base64.length * 3) / 4);
  if (approxBytes <= 0 || approxBytes > maxBytes) {
    return {
      ok: false,
      error: `Image is too large. Keep it under ${Math.round(maxBytes / 1024)} KB.`,
    };
  }
  if (mime === 'image/svg+xml') {
    const decoded = Buffer.from(base64, 'base64').toString('utf8');
    if (/<script|on\w+\s*=|javascript:|<foreignobject|<iframe/i.test(decoded)) {
      return { ok: false, error: 'SVG contains unsupported active content.' };
    }
  }
  const extMap: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/x-icon': 'ico',
    'image/vnd.microsoft.icon': 'ico',
    'image/svg+xml': 'svg',
  };
  return { ok: true, mime, ext: extMap[mime] || 'png', normalized: `data:${mime};base64,${base64}` };
}

// =====================================================================
// In-memory store mirroring migrations/0001_init.sql & 0002_seed.sql
// (Zero runtime DDL — in Cloudflare Workers deployment this is D1.)
// =====================================================================
let claimedAdminPasscodeHash = '';

const settings = {
  storeName: 'PassDesk',
  tagline: 'Verified AI, OTT & SaaS plans delivered fast.',
  logoUrl: '',
  faviconUrl: '',
  siteUrl: '',
  currencySymbol: '৳',
  bkashNumber: '01711-000111',
  nagadNumber: '01812-000222',
  rocketNumber: '01913-0003338',
  supportWhatsapp: '+8801711000111',
  supportEmail: 'support@passdesk.store',
  googleLoginEnabled: false,
  googleClientId: '',
  googleClientSecretEnc: '',
  takapulseEnabled: '' as '' | '1' | '0',
  takapulseBaseUrl: '',
  takapulseBrandKeyEnc: '',
};

const users: UserRecord[] = [];

const products: ProductRecord[] = [
  {
    id: 'prod_google_ai_family',
    slug: 'google-ai-pro-family-slot',
    category: 'ai',
    name: 'Google AI Pro — Family Slot',
    tagline: '2 TB cloud storage and Gemini Pro on your own Gmail.',
    description:
      'Join a verified Google One family group using your personal Gmail. Your files, Drive, and chats stay completely private while unlocking Gemini Pro and workspace AI tools.',
    deliveryType: 'invite_slot',
    warrantyLabel: 'Full-term warranty',
    warrantyDays: 30,
    mediaPath: 'card_google_ai_1797687076899.jpg',
    featured: true,
    active: true,
    sortOrder: 1,
    instructionsEn:
      'Submit the Gmail address you want invited. Accept the Google Family invitation email within 24 hours and stay inside the group for the full duration.',
    instructionsBn:
      'যে জিমেইল অ্যাকাউন্টে অ্যাক্সেস চান সেটি চেকআউটে লিখুন। ২৪ ঘণ্টার মধ্যে গুগল ফ্যামিলি ইনভাইট ইমেইলটি অ্যাক্সেপ্ট করুন এবং মেয়াদ শেষ হওয়ার আগে ফ্যামিলি গ্রুপ ত্যাগ করবেন না।',
  },
  {
    id: 'prod_google_ai_3m',
    slug: 'google-ai-pro-3m-personal',
    category: 'ai',
    name: 'Google AI Pro — 3-Month Personal Email',
    tagline: 'Private 90-day activation tied directly to your personal email.',
    description:
      'Uninterrupted 90-day Google AI Pro access with 2 TB cloud storage, NotebookLM Plus, and deep research capabilities activated directly on your personal email address.',
    deliveryType: 'invite_slot',
    warrantyLabel: '90-day replacement',
    warrantyDays: 90,
    mediaPath: 'card_google_ai_1797687076899.jpg',
    featured: true,
    active: true,
    sortOrder: 2,
    instructionsEn:
      'Provide your personal Gmail address. Activation completes within 15–45 minutes after TrxID verification.',
    instructionsBn:
      'আপনার ব্যক্তিগত জিমেইল ঠিকানা দিন। TrxID যাচাইয়ের ১৫–৪৫ মিনিটের মধ্যে অ্যাক্টিভেশন সম্পন্ন হবে।',
  },
  {
    id: 'prod_gemini_plus',
    slug: 'gemini-plus-plan',
    category: 'ai',
    name: 'Gemini Plus — 1M / 12M',
    tagline: 'Dedicated login credentials delivered right after confirmation.',
    description:
      'Fast access to Gemini Plus with ready-to-use login credentials delivered immediately upon TakaPulse, bKash, Nagad, Rocket, or wallet payment confirmation.',
    deliveryType: 'instant_stock',
    warrantyLabel: '30-day replacement',
    warrantyDays: 30,
    mediaPath: 'card_google_ai_1797687076899.jpg',
    featured: true,
    active: true,
    sortOrder: 3,
    instructionsEn:
      'Copy your delivered login details from Orders. Avoid changing recovery email or billing profile to keep full warranty coverage.',
    instructionsBn:
      'অর্ডার পেজ থেকে লগইন তথ্য কপি করুন। ওয়ারেন্টি বজায় রাখতে রিকভারি ইমেইল বা বিলিং সেটিংস পরিবর্তন করবেন না।',
  },
  {
    id: 'prod_netflix_uhd',
    slug: 'netflix-4k-uhd-slot',
    category: 'ott',
    name: 'Netflix 4K UHD — Private Profile',
    tagline: 'PIN-locked Ultra HD screen with instant delivery.',
    description:
      'Dedicated single-screen profile inside a billed 4K Ultra HD household plan. Works smoothly on Smart TV, mobile, and desktop browsers with full-term support.',
    deliveryType: 'instant_stock',
    warrantyLabel: 'Full-term warranty',
    warrantyDays: 30,
    mediaPath: 'card_streaming_ott_1797687081323.jpg',
    featured: true,
    active: true,
    sortOrder: 4,
    instructionsEn:
      'Sign in on 1 device at a time using your assigned profile name and PIN. Do not rename other profiles.',
    instructionsBn:
      'নির্ধারিত প্রোফাইল ও PIN ব্যবহার করে একবারে কেবল ১টি ডিভাইসে ব্যবহার করুন। অন্য কারো প্রোফাইল পরিবর্তন করবেন না।',
  },
  {
    id: 'prod_notion_plus',
    slug: 'notion-plus-workspace',
    category: 'saas',
    name: 'Notion Plus — Team Invite',
    tagline: 'Unlimited blocks, 30-day history, and custom workspace sites.',
    description:
      'Upgrade your personal Notion workspace email via verified team invite with complete privacy controls and renewal alerts ahead of expiry.',
    deliveryType: 'invite_slot',
    warrantyLabel: 'Full-term warranty',
    warrantyDays: 90,
    mediaPath: 'card_saas_productivity_1797687082088.jpg',
    featured: false,
    active: true,
    sortOrder: 5,
    instructionsEn:
      'Enter your Notion account email during checkout. Accept the workspace invite link sent to your inbox.',
    instructionsBn:
      'চেকআউটে আপনার নোটেশন ইমেইল লিখুন। ইনবক্সে যাওয়া ওয়ার্কস্পেস ইনভাইট লিংকটি অ্যাক্সেপ্ট করুন।',
  },
  {
    id: 'prod_win11_pro_key',
    slug: 'windows-11-pro-retail-key',
    category: 'license',
    name: 'Windows 11 Pro — Retail Key',
    tagline: 'Genuine 25-character retail license with instant delivery.',
    description:
      'One-time activation retail license key for Windows 11 Pro (64-bit). Instant digital delivery immediately after TrxID verification or wallet payment.',
    deliveryType: 'instant_stock',
    warrantyLabel: 'Lifetime activation',
    warrantyDays: 365,
    mediaPath: 'card_cloud_license_1797687097455.jpg',
    featured: false,
    active: true,
    sortOrder: 6,
    instructionsEn:
      'Open Settings → System → Activation → Change product key, then paste the 25-character license key.',
    instructionsBn:
      'Settings → System → Activation → Change product key এ গিয়ে ২৫-অক্ষরের কী পেস্ট করুন।',
  },
];

const plans: PlanRecord[] = [
  {
    id: 'plan_gai_fam_1m',
    productId: 'prod_google_ai_family',
    label: '1 Month Slot',
    durationMonths: 1,
    durationLabel: '1 Month',
    priceBdt: 390,
    comparePriceBdt: 650,
    warrantyDays: 30,
    deliveryType: 'invite_slot',
    manualSlotQuota: 18,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'plan_gai_fam_3m',
    productId: 'prod_google_ai_family',
    label: '3 Months Slot',
    durationMonths: 3,
    durationLabel: '3 Months',
    priceBdt: 1050,
    comparePriceBdt: 1950,
    warrantyDays: 90,
    deliveryType: 'invite_slot',
    manualSlotQuota: 12,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'plan_gai_fam_12m',
    productId: 'prod_google_ai_family',
    label: '12 Months Slot',
    durationMonths: 12,
    durationLabel: '12 Months',
    priceBdt: 3600,
    comparePriceBdt: 6900,
    warrantyDays: 365,
    deliveryType: 'invite_slot',
    manualSlotQuota: 6,
    active: true,
    sortOrder: 3,
  },
  {
    id: 'plan_gai_3m_pers',
    productId: 'prod_google_ai_3m',
    label: '3 Months Personal',
    durationMonths: 3,
    durationLabel: '3 Months',
    priceBdt: 1150,
    comparePriceBdt: 2100,
    warrantyDays: 90,
    deliveryType: 'invite_slot',
    manualSlotQuota: 14,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'plan_gemini_1m',
    productId: 'prod_gemini_plus',
    label: '1 Month Ready Account',
    durationMonths: 1,
    durationLabel: '1 Month',
    priceBdt: 450,
    comparePriceBdt: 750,
    warrantyDays: 30,
    deliveryType: 'instant_stock',
    manualSlotQuota: 0,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'plan_gemini_12m',
    productId: 'prod_gemini_plus',
    label: '12 Months Ready Account',
    durationMonths: 12,
    durationLabel: '12 Months',
    priceBdt: 3990,
    comparePriceBdt: 7800,
    warrantyDays: 365,
    deliveryType: 'instant_stock',
    manualSlotQuota: 0,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'plan_netflix_1m',
    productId: 'prod_netflix_uhd',
    label: '1 Month UHD Profile',
    durationMonths: 1,
    durationLabel: '1 Month',
    priceBdt: 320,
    comparePriceBdt: 450,
    warrantyDays: 30,
    deliveryType: 'instant_stock',
    manualSlotQuota: 0,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'plan_netflix_3m',
    productId: 'prod_netflix_uhd',
    label: '3 Months UHD Profile',
    durationMonths: 3,
    durationLabel: '3 Months',
    priceBdt: 890,
    comparePriceBdt: 1350,
    warrantyDays: 90,
    deliveryType: 'instant_stock',
    manualSlotQuota: 0,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'plan_notion_3m',
    productId: 'prod_notion_plus',
    label: '3 Months Invite',
    durationMonths: 3,
    durationLabel: '3 Months',
    priceBdt: 590,
    comparePriceBdt: 1100,
    warrantyDays: 90,
    deliveryType: 'invite_slot',
    manualSlotQuota: 10,
    active: true,
    sortOrder: 1,
  },
  {
    id: 'plan_notion_12m',
    productId: 'prod_notion_plus',
    label: '12 Months Invite',
    durationMonths: 12,
    durationLabel: '12 Months',
    priceBdt: 1890,
    comparePriceBdt: 3600,
    warrantyDays: 365,
    deliveryType: 'invite_slot',
    manualSlotQuota: 5,
    active: true,
    sortOrder: 2,
  },
  {
    id: 'plan_win11_key',
    productId: 'prod_win11_pro_key',
    label: '1 PC Retail License',
    durationMonths: 12,
    durationLabel: '12 Months',
    priceBdt: 790,
    comparePriceBdt: 1650,
    warrantyDays: 365,
    deliveryType: 'instant_stock',
    manualSlotQuota: 0,
    active: true,
    sortOrder: 1,
  },
];

const stockItems: StockRecord[] = [
  {
    id: 'stk_gem_1',
    planId: 'plan_gemini_1m',
    productId: 'prod_gemini_plus',
    itemType: 'credential',
    payloadEmail: 'gem.vault01@passdesk.local',
    payloadSecret: 'GPro#8841!Vault',
    notes: 'Profile 1 · Keep recovery unchanged',
    status: 'available',
    orderId: null,
    assignedToUserId: null,
    soldAt: null,
    createdAt: daysAgoIso(4),
  },
  {
    id: 'stk_gem_2',
    planId: 'plan_gemini_1m',
    productId: 'prod_gemini_plus',
    itemType: 'credential',
    payloadEmail: 'gem.vault02@passdesk.local',
    payloadSecret: 'GPro#2290!Vault',
    notes: 'Profile 2 · Verified active',
    status: 'available',
    orderId: null,
    assignedToUserId: null,
    soldAt: null,
    createdAt: daysAgoIso(3),
  },
  {
    id: 'stk_gem_12_1',
    planId: 'plan_gemini_12m',
    productId: 'prod_gemini_plus',
    itemType: 'credential',
    payloadEmail: 'gem.yr01@passdesk.local',
    payloadSecret: 'GYear#7710!Vault',
    notes: 'Annual seat · Full replacement warranty',
    status: 'available',
    orderId: null,
    assignedToUserId: null,
    soldAt: null,
    createdAt: daysAgoIso(2),
  },
  {
    id: 'stk_nflx_1',
    planId: 'plan_netflix_1m',
    productId: 'prod_netflix_uhd',
    itemType: 'credential',
    payloadEmail: 'uhd.pool01@passdesk.local',
    payloadSecret: 'Stream#4410 | PIN: 4821',
    notes: 'Screen 3 · 4K UHD',
    status: 'available',
    orderId: null,
    assignedToUserId: null,
    soldAt: null,
    createdAt: daysAgoIso(2),
  },
  {
    id: 'stk_nflx_2',
    planId: 'plan_netflix_1m',
    productId: 'prod_netflix_uhd',
    itemType: 'credential',
    payloadEmail: 'uhd.pool02@passdesk.local',
    payloadSecret: 'Stream#8821 | PIN: 7190',
    notes: 'Screen 2 · 4K UHD',
    status: 'available',
    orderId: null,
    assignedToUserId: null,
    soldAt: null,
    createdAt: daysAgoIso(1),
  },
  {
    id: 'stk_nflx_3m_1',
    planId: 'plan_netflix_3m',
    productId: 'prod_netflix_uhd',
    itemType: 'credential',
    payloadEmail: 'uhd.qtr01@passdesk.local',
    payloadSecret: 'Stream#9124 | PIN: 3042',
    notes: 'Screen 1 · 90-day lock',
    status: 'available',
    orderId: null,
    assignedToUserId: null,
    soldAt: null,
    createdAt: daysAgoIso(1),
  },
  {
    id: 'stk_win_1',
    planId: 'plan_win11_key',
    productId: 'prod_win11_pro_key',
    itemType: 'license_key',
    payloadEmail: null,
    payloadSecret: 'W11PR-X8K2M-9Q4TN-7V2PL-DEMO1',
    notes: 'Retail online activation key',
    status: 'available',
    orderId: null,
    assignedToUserId: null,
    soldAt: null,
    createdAt: daysAgoIso(5),
  },
  {
    id: 'stk_win_2',
    planId: 'plan_win11_key',
    productId: 'prod_win11_pro_key',
    itemType: 'license_key',
    payloadEmail: null,
    payloadSecret: 'W11PR-M3R7B-6L8WC-4J9DX-DEMO2',
    notes: 'Retail online activation key',
    status: 'available',
    orderId: null,
    assignedToUserId: null,
    soldAt: null,
    createdAt: daysAgoIso(3),
  },
];

const orders: OrderRecord[] = [
  {
    id: 'ord_seed_1',
    orderNumber: 'PD-482910',
    userId: null,
    buyerName: 'Farhan Ahmed',
    buyerEmail: 'farhan.ahmed@example.com',
    buyerPhone: '01715223344',
    productId: 'prod_google_ai_family',
    planId: 'plan_gai_fam_1m',
    productName: 'Google AI Pro — Family Slot',
    planLabel: '1 Month Slot',
    deliveryType: 'invite_slot',
    inviteEmail: 'farhan.ahmed@gmail.com',
    amountBdt: 390,
    paymentMethod: 'bkash',
    senderNumber: '01715223344',
    trxId: 'CBL8X92K1M',
    paymentStatus: 'pending_verification',
    fulfillmentStatus: 'awaiting_payment',
    deliveredStockId: null,
    deliveredEmail: null,
    deliveredSecret: null,
    deliveredNotes: null,
    warrantyUntil: null,
    expiresAt: null,
    renewedFromOrderId: null,
    createdAt: daysAgoIso(0.2),
    updatedAt: daysAgoIso(0.2),
  },
  {
    id: 'ord_seed_2',
    orderNumber: 'PD-482805',
    userId: null,
    buyerName: 'Nusrat Jahan',
    buyerEmail: 'nusrat.jahan@example.com',
    buyerPhone: '01819334455',
    productId: 'prod_google_ai_3m',
    planId: 'plan_gai_3m_pers',
    productName: 'Google AI Pro — 3-Month Personal Email',
    planLabel: '3 Months Personal',
    deliveryType: 'invite_slot',
    inviteEmail: 'nusrat.work@gmail.com',
    amountBdt: 1150,
    paymentMethod: 'nagad',
    senderNumber: '01819334455',
    trxId: 'NGD55409KL',
    paymentStatus: 'paid',
    fulfillmentStatus: 'pending_invite',
    deliveredStockId: null,
    deliveredEmail: null,
    deliveredSecret: null,
    deliveredNotes: null,
    warrantyUntil: daysFromNowIso(88),
    expiresAt: daysFromNowIso(88),
    renewedFromOrderId: null,
    createdAt: daysAgoIso(1),
    updatedAt: daysAgoIso(0.9),
  },
  {
    id: 'ord_seed_3',
    orderNumber: 'PD-481920',
    userId: null,
    buyerName: 'Tanvir Hossain',
    buyerEmail: 'tanvir.h@example.com',
    buyerPhone: '01911445566',
    productId: 'prod_netflix_uhd',
    planId: 'plan_netflix_1m',
    productName: 'Netflix 4K UHD — Private Profile',
    planLabel: '1 Month UHD Profile',
    deliveryType: 'instant_stock',
    inviteEmail: null,
    amountBdt: 320,
    paymentMethod: 'rocket',
    senderNumber: '01911445566',
    trxId: 'RKT90817PQ',
    paymentStatus: 'paid',
    fulfillmentStatus: 'active',
    deliveredStockId: 'stk_sold_seed',
    deliveredEmail: 'uhd.active09@passdesk.local',
    deliveredSecret: 'Watch#9021 | PIN: 5512',
    deliveredNotes: 'Screen 4 · Expires soon',
    warrantyUntil: daysFromNowIso(4),
    expiresAt: daysFromNowIso(4),
    renewedFromOrderId: null,
    createdAt: daysAgoIso(26),
    updatedAt: daysAgoIso(26),
  },
];

const transactions: TransactionRecord[] = [
  {
    id: 'txn_seed_1',
    userId: null,
    orderId: 'ord_seed_1',
    buyerEmail: 'farhan.ahmed@example.com',
    type: 'order_payment',
    method: 'bkash',
    amountBdt: 390,
    senderNumber: '01715223344',
    trxId: 'CBL8X92K1M',
    status: 'pending',
    createdAt: daysAgoIso(0.2),
    verifiedAt: null,
  },
  {
    id: 'txn_seed_2',
    userId: null,
    orderId: 'ord_seed_2',
    buyerEmail: 'nusrat.jahan@example.com',
    type: 'order_payment',
    method: 'nagad',
    amountBdt: 1150,
    senderNumber: '01819334455',
    trxId: 'NGD55409KL',
    status: 'verified',
    createdAt: daysAgoIso(1),
    verifiedAt: daysAgoIso(0.9),
  },
  {
    id: 'txn_seed_3',
    userId: null,
    orderId: 'ord_seed_3',
    buyerEmail: 'tanvir.h@example.com',
    type: 'order_payment',
    method: 'rocket',
    amountBdt: 320,
    senderNumber: '01911445566',
    trxId: 'RKT90817PQ',
    status: 'verified',
    createdAt: daysAgoIso(26),
    verifiedAt: daysAgoIso(26),
  },
];

const warrantyClaims: WarrantyClaimRecord[] = [];

const bundles: BundleRecord[] = [
  {
    id: 'bnd_ai_ott',
    name: 'Google AI Pro + OTT Starter Pack',
    tagline: 'Pair everyday AI productivity with HD streaming in one fast checkout.',
    badgeLabel: 'Best Value',
    accent: 'indigo',
    items: [
      'Google AI Pro — Family Slot (1 Month)',
      'Streaming UHD 4K Shared Profile (1 Month)',
      '30-day replacement warranty included',
    ],
    primaryPlanId: 'plan_gai_fam_1m',
    originalPriceBdt: 740,
    bundlePriceBdt: 590,
    savingsBdt: 150,
    active: true,
  },
  {
    id: 'bnd_ai_creator',
    name: 'Creator AI Power Bundle',
    tagline: 'Long-term personal AI access bundled with workspace design perks.',
    badgeLabel: 'Popular',
    accent: 'violet',
    items: [
      'Google AI Pro — 3-Month Personal Email',
      'Design & Workspace Pro Seat (1 Month)',
      '90-day priority warranty support',
    ],
    primaryPlanId: 'plan_gai_3m_pers',
    originalPriceBdt: 1450,
    bundlePriceBdt: 1190,
    savingsBdt: 260,
    active: true,
  },
];

const coupons: CouponRecord[] = [
  {
    id: 'cpn_welcome10',
    code: 'WELCOME10',
    discountType: 'percent',
    discountValue: 10,
    minOrderBdt: 200,
    expiresAt: null,
    usedCount: 14,
    active: true,
    createdAt: daysAgoIso(30),
  },
  {
    id: 'cpn_ai50',
    code: 'AI50',
    discountType: 'flat',
    discountValue: 50,
    minOrderBdt: 350,
    expiresAt: daysFromNowIso(90),
    usedCount: 8,
    active: true,
    createdAt: daysAgoIso(14),
  },
  {
    id: 'cpn_save100',
    code: 'SAVE100',
    discountType: 'flat',
    discountValue: 100,
    minOrderBdt: 900,
    expiresAt: daysFromNowIso(60),
    usedCount: 3,
    active: true,
    createdAt: daysAgoIso(7),
  },
];

const stockAlerts: StockAlertRecord[] = [];

function evaluateCoupon(
  rawCode: string,
  subtotalBdt: number
):
  | {
      ok: true;
      coupon: CouponRecord;
      discountBdt: number;
      finalAmountBdt: number;
    }
  | { ok: false; error: string } {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Enter a promo code.' };
  const found = coupons.find((c) => c.code === code && c.active);
  if (!found) return { ok: false, error: 'Promo code is invalid or paused.' };
  if (found.expiresAt && new Date(found.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: 'This promo code has expired.' };
  }
  if (subtotalBdt < found.minOrderBdt) {
    return { ok: false, error: `Minimum order ৳${found.minOrderBdt} required for ${found.code}.` };
  }
  const rawDiscount =
    found.discountType === 'percent'
      ? Math.round((subtotalBdt * found.discountValue) / 100)
      : Math.round(found.discountValue);
  const discountBdt = Math.max(0, Math.min(rawDiscount, Math.max(0, subtotalBdt - 10)));
  const finalAmountBdt = Math.max(10, subtotalBdt - discountBdt);
  return { ok: true, coupon: found, discountBdt, finalAmountBdt };
}

function serializePlan(plan: PlanRecord) {
  const availableStock = stockItems.filter(
    (item) => item.planId === plan.id && item.status === 'available'
  ).length;
  return {
    ...plan,
    availableStock,
    effectiveStock: plan.deliveryType === 'invite_slot' ? plan.manualSlotQuota : availableStock,
  };
}

function serializeProduct(product: ProductRecord, includeInactivePlans = false) {
  const productPlans = plans
    .filter((p) => p.productId === product.id && (includeInactivePlans || p.active))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.priceBdt - b.priceBdt)
    .map(serializePlan);
  return {
    ...product,
    mediaUrl: resolveMediaUrl(product.mediaPath),
    plans: productPlans,
  };
}

function sanitizeUser(user: UserRecord) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl || null,
    role: user.role,
    walletBalanceBdt: user.walletBalanceBdt,
    locale: user.locale,
  };
}

function claimNextStock(planId: string, orderId: string, userId: string | null): StockRecord | null {
  const idx = stockItems.findIndex((s) => s.planId === planId && s.status === 'available');
  if (idx === -1) return null;
  const item = stockItems[idx];
  item.status = 'sold';
  item.orderId = orderId;
  item.assignedToUserId = userId;
  item.soldAt = new Date().toISOString();
  return item;
}

function noStore(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  next();
}

function resolveRequestOrigin(req: Request): string {
  const override = parseSafeSiteUrl(settings.siteUrl);
  if (override) return override;
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const isLoopback = !hostHeader || /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(hostHeader);
  const envOrigin = parseSafeSiteUrl(process.env.APP_URL || '');
  if (envOrigin && isLoopback) return envOrigin;
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const proto = protoHeader === 'http' ? 'http' : 'https';
  if (hostHeader) {
    try {
      return new URL(`${proto}://${hostHeader}`).origin;
    } catch {
      // Fallback below
    }
  }
  return envOrigin || '';
}

function attachAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  req.auth = null;
  req.authViaCookie = false;
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const verified = verifyToken(token);
    if (verified) {
      req.auth = verified;
      next();
      return;
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const sessionCookie = cookies[SESSION_COOKIE_NAME];
  if (sessionCookie) {
    const verified = verifyToken(sessionCookie);
    if (verified) {
      req.auth = verified;
      req.authViaCookie = true;
    }
  }
  next();
}

function requireBuyerOrAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.auth) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.auth || req.auth.role !== 'admin') {
    res.status(403).json({ error: 'Admin sign-in is required.' });
    return;
  }
  next();
}

function isAdminPasscodeConfigured(): boolean {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  return envPass.length > 0 || claimedAdminPasscodeHash.length > 0;
}

function verifyAdminPasscode(passcode: string): boolean {
  const envPass = (process.env.ADMIN_PASSCODE || '').trim();
  if (envPass.length > 0) {
    const a = Buffer.from(passcode, 'utf8');
    const b = Buffer.from(envPass, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (claimedAdminPasscodeHash.length > 0) {
    return verifyPassword(passcode, claimedAdminPasscodeHash);
  }
  return false;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use(attachAuth);

  // Enforce no-store on all sensitive/user/order/stock endpoints
  app.use('/api/auth', noStore);
  app.use('/api/user', noStore);
  app.use('/api/orders', noStore);
  app.use('/api/payments', noStore);
  app.use('/api/webhooks', noStore);
  app.use('/api/wallet', noStore);
  app.use('/api/warranties', noStore);
  app.use('/api/admin', noStore);

  const getEffectiveTakaPulseConfig = async () => {
    const savedUrl = (settings.takapulseBaseUrl || '').trim().replace(/\/+$/, '');
    const savedKey = await decryptSecret(settings.takapulseBrandKeyEnc);
    const envUrl = (process.env.PAYMENT_GATEWAY_URL || '').trim().replace(/\/+$/, '');
    const envKey = (process.env.PAYMENT_GATEWAY_API_KEY || '').trim();
    const baseUrl = savedUrl || envUrl;
    const brandKey = savedKey || envKey;
    const hasBrandKey = Boolean(savedKey);
    const enabled =
      settings.takapulseEnabled === '1'
        ? true
        : settings.takapulseEnabled === '0'
        ? false
        : Boolean(baseUrl && brandKey);
    return {
      enabled,
      takapulseEnabled: enabled ? ('1' as const) : ('0' as const),
      savedUrl,
      baseUrl,
      brandKey,
      hasBrandKey,
      configured: Boolean(enabled && baseUrl && brandKey),
    };
  };

  const getEffectiveGoogleConfig = async () => {
    const clientId = (settings.googleClientId || process.env.GOOGLE_CLIENT_ID || '').trim();
    const storedSecret = await decryptSecret(settings.googleClientSecretEnc);
    const clientSecret = storedSecret || (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    const enabled = Boolean(settings.googleLoginEnabled);
    return {
      enabled,
      clientId,
      clientSecret,
      secretConfigured: Boolean(clientSecret),
      configured: Boolean(clientId && clientSecret),
    };
  };

  const buildPublicSettings = async (req: Request) => {
    const [google, takaPulse] = await Promise.all([
      getEffectiveGoogleConfig(),
      getEffectiveTakaPulseConfig(),
    ]);
    return {
      storeName: settings.storeName,
      tagline: settings.tagline,
      logoUrl: settings.logoUrl,
      faviconUrl: settings.faviconUrl,
      siteUrl: settings.siteUrl,
      detectedOrigin: resolveRequestOrigin(req),
      currencySymbol: settings.currencySymbol,
      bkashNumber: settings.bkashNumber,
      nagadNumber: settings.nagadNumber,
      rocketNumber: settings.rocketNumber,
      supportWhatsapp: settings.supportWhatsapp,
      supportEmail: settings.supportEmail,
      takapulseConfigured: takaPulse.configured,
      googleLoginEnabled: google.enabled,
      googleClientId: google.clientId,
      googleSecretConfigured: google.secretConfigured,
      googleConfigured: google.configured,
    };
  };

  // Public ZxStudio-compatible Release Notes Feed
  app.options('/api/releases', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(204).end();
  });

  app.get('/api/releases', (_req, res) => {
    try {
      const releasesPath = path.resolve(process.cwd(), 'src/data/releases.json');
      const raw = fs.readFileSync(releasesPath, 'utf8');
      const payload = JSON.parse(raw);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Unable to load release notes feed.' });
    }
  });

  // Public Catalog
  app.get('/api/catalog', async (req, res) => {
    const activeProducts = products
      .filter((p) => p.active)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((p) => serializeProduct(p, false));
    res.json({
      products: activeProducts,
      bundles: bundles.filter((b) => b.active),
      settings: await buildPublicSettings(req),
    });
  });

  // Public Coupon Validation
  app.post('/api/coupons/validate', (req, res) => {
    const code = String(req.body?.code || '');
    const subtotalBdt = Number(req.body?.subtotalBdt || 0);
    if (!Number.isFinite(subtotalBdt) || subtotalBdt <= 0) {
      res.status(400).json({ error: 'Invalid order amount.' });
      return;
    }
    const check = evaluateCoupon(code, subtotalBdt);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    res.json({
      coupon: {
        code: check.coupon.code,
        label:
          check.coupon.discountType === 'percent'
            ? `${check.coupon.discountValue}% off`
            : `৳${check.coupon.discountValue} off`,
        discountType: check.coupon.discountType,
        discountValue: check.coupon.discountValue,
        discountBdt: check.discountBdt,
        finalAmountBdt: check.finalAmountBdt,
      },
    });
  });

  // Public Restock Alert Subscription
  app.post('/api/stock-alerts', (req, res) => {
    const productId = String(req.body?.productId || '').trim();
    const planId = req.body?.planId ? String(req.body.planId).trim() : null;
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!productId || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const product = products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }
    const plan = planId ? plans.find((p) => p.id === planId) : null;
    const existing = stockAlerts.find(
      (a) =>
        a.productId === productId &&
        a.planId === (plan?.id || null) &&
        a.email === email &&
        a.status === 'waiting'
    );
    if (existing) {
      res.status(200).json({ alert: existing });
      return;
    }
    const alert: StockAlertRecord = {
      id: `alt_${crypto.randomUUID()}`,
      productId: product.id,
      planId: plan?.id || null,
      email,
      productName: product.name,
      planLabel: plan?.label || '',
      status: 'waiting',
      createdAt: new Date().toISOString(),
    };
    stockAlerts.unshift(alert);
    res.status(201).json({ alert });
  });

  // Auth routes
  app.post('/api/auth/register', (req, res) => {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim();
    const password = String(req.body?.password || '');

    if (fullName.length < 2 || !email.includes('@') || password.length < 8) {
      res.status(400).json({ error: 'Enter your name, a valid email, and a password of 8+ characters.' });
      return;
    }
    if (users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const user: UserRecord = {
      id: `usr_${crypto.randomUUID()}`,
      email,
      phone: phone || null,
      fullName,
      passwordHash: hashPassword(password),
      role: 'buyer',
      walletBalanceBdt: 0,
      locale: 'en',
      createdAt: new Date().toISOString(),
    };
    users.push(user);

    const token = signToken({
      sub: user.id,
      role: user.role,
      email: user.email,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
    });
    res.status(201).json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signToken({
      sub: user.id,
      role: user.role,
      email: user.email,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
    });
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    if (req.authViaCookie) {
      const origin = String(req.headers.origin || '').trim();
      const expected = resolveRequestOrigin(req);
      if (!origin || (expected && origin !== expected)) {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    }
    setCookieHeader(res, SESSION_COOKIE_NAME, '', { path: '/', maxAge: 0 });
    res.json({ ok: true });
  });

  // Google OAuth 2.0 (Popup URL + Standard Redirect + Callback)
  const buildGoogleAuthRedirect = async (req: Request, res: Response) => {
    const google = await getEffectiveGoogleConfig();
    if (!google.enabled) {
      return { error: 'Google Login is currently disabled.', status: 403 as const };
    }
    if (!google.configured) {
      return {
        error: 'Google Login credentials have not been configured in Admin Settings yet.',
        status: 503 as const,
      };
    }
    const origin = resolveRequestOrigin(req);
    const redirectUri = `${origin}/api/auth/google/callback`;
    const { state, nonce } = createOAuthState(redirectUri);
    setCookieHeader(res, STATE_COOKIE_NAME, nonce, {
      path: '/api/auth/google/callback',
      maxAge: 600,
    });
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', google.clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('prompt', 'select_account');
    return { url: authUrl.toString() };
  };

  app.get('/api/auth/google/url', async (req, res) => {
    const result = await buildGoogleAuthRedirect(req, res);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ url: result.url });
  });

  app.get('/api/auth/google', async (req, res) => {
    const result = await buildGoogleAuthRedirect(req, res);
    if ('error' in result) {
      res.status(result.status).send(renderOAuthCallbackHtml(false, result.error));
      return;
    }
    res.redirect(302, result.url);
  });

  const handleGoogleCallback = async (req: Request, res: Response) => {
    const errorParam = String(req.query.error || '').trim();
    const code = String(req.query.code || '').trim();
    const state = String(req.query.state || '').trim();
    const cookies = parseCookies(req.headers.cookie);
    const cookieNonce = cookies[STATE_COOKIE_NAME];
    setCookieHeader(res, STATE_COOKIE_NAME, '', {
      path: '/api/auth/google/callback',
      maxAge: 0,
    });

    if (errorParam || !code) {
      res.status(400).send(renderOAuthCallbackHtml(false, 'Google sign-in was cancelled.'));
      return;
    }

    const redirectUri = consumeOAuthState(state, cookieNonce);
    if (!redirectUri) {
      res.status(400).send(renderOAuthCallbackHtml(false, 'Sign-in session expired. Please try again.'));
      return;
    }

    const google = await getEffectiveGoogleConfig();
    if (!google.enabled || !google.configured) {
      res.status(400).send(renderOAuthCallbackHtml(false, 'Google Login is not available right now.'));
      return;
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: google.clientId,
          client_secret: google.clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }).toString(),
        signal: AbortSignal.timeout(8000),
      });
      const tokenJson = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
      if (!tokenRes.ok || !tokenJson.access_token) {
        res.status(400).send(renderOAuthCallbackHtml(false, 'Unable to verify Google sign-in code.'));
        return;
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        signal: AbortSignal.timeout(8000),
      });
      const profile = (await profileRes.json().catch(() => ({}))) as {
        email?: string;
        email_verified?: boolean;
        name?: string;
        picture?: string;
      };
      const email = String(profile.email || '').trim().toLowerCase();
      if (!profileRes.ok || !email || !email.includes('@') || profile.email_verified === false) {
        res.status(400).send(renderOAuthCallbackHtml(false, 'Your Google email could not be verified.'));
        return;
      }

      let user = users.find((u) => u.email === email);
      const displayName = String(profile.name || email.split('@')[0]).trim().slice(0, 80);
      const pictureUrl =
        typeof profile.picture === 'string' && profile.picture.startsWith('https://')
          ? profile.picture
          : null;

      if (!user) {
        user = {
          id: `usr_${crypto.randomUUID()}`,
          email,
          phone: null,
          fullName: displayName,
          avatarUrl: pictureUrl,
          passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
          role: 'buyer',
          walletBalanceBdt: 0,
          locale: 'en',
          createdAt: new Date().toISOString(),
        };
        users.push(user);
      } else {
        if (pictureUrl) user.avatarUrl = pictureUrl;
        if (displayName && !user.fullName) user.fullName = displayName;
      }

      const sessionToken = signToken({
        sub: user.id,
        role: user.role,
        email: user.email,
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
      });
      setCookieHeader(res, SESSION_COOKIE_NAME, sessionToken, {
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });

      res.status(200).send(renderOAuthCallbackHtml(true));
    } catch {
      res.status(500).send(renderOAuthCallbackHtml(false, 'Could not complete Google sign-in.'));
    }
  };

  app.get('/api/auth/google/callback', handleGoogleCallback);
  app.get('/api/auth/google/callback/', handleGoogleCallback);

  app.get('/api/auth/me', requireBuyerOrAdmin, (req: AuthedRequest, res) => {
    if (req.auth?.role === 'admin' && req.auth.sub === 'admin_console') {
      res.json({
        user: {
          id: 'admin_console',
          email: req.auth.email,
          phone: null,
          fullName: 'Store Admin',
          role: 'admin',
          walletBalanceBdt: 0,
          locale: 'en',
        },
      });
      return;
    }
    const user = users.find((u) => u.id === req.auth?.sub);
    if (!user) {
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  app.patch('/api/user/locale', requireBuyerOrAdmin, (req: AuthedRequest, res) => {
    const locale = req.body?.locale === 'bn' ? 'bn' : 'en';
    const user = users.find((u) => u.id === req.auth?.sub);
    if (user) {
      user.locale = locale;
    }
    res.json({ locale });
  });

  // Buyer Orders & Lookup
  app.get('/api/user/orders', requireBuyerOrAdmin, (req: AuthedRequest, res) => {
    const userEmail = (req.auth?.email || '').toLowerCase();
    const userOrders = orders
      .filter((o) => o.userId === req.auth?.sub || o.buyerEmail.toLowerCase() === userEmail)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const userClaims = warrantyClaims.filter((c) =>
      userOrders.some((o) => o.id === c.orderId)
    );
    res.json({ orders: userOrders, claims: userClaims });
  });

  app.get('/api/orders/lookup', (req, res) => {
    const orderNumber = String(req.query.orderNumber || '').trim().toUpperCase();
    const email = String(req.query.email || '').trim().toLowerCase();
    if (!orderNumber || !email.includes('@')) {
      res.status(400).json({ error: 'Provide both your Order Number and email address.' });
      return;
    }
    const found = orders.find(
      (o) => o.orderNumber.toUpperCase() === orderNumber && o.buyerEmail.toLowerCase() === email
    );
    if (!found) {
      res.status(404).json({ error: 'No matching order found for that email and order number.' });
      return;
    }
    const claims = warrantyClaims.filter((c) => c.orderId === found.id);
    res.json({ order: found, claims });
  });

  app.post('/api/orders', (req: AuthedRequest, res) => {
    const planId = String(req.body?.planId || '').trim();
    const plan = plans.find((p) => p.id === planId && p.active);
    const product = plan ? products.find((pr) => pr.id === plan.productId && pr.active) : null;
    if (!plan || !product) {
      res.status(404).json({ error: 'Selected plan is currently unavailable.' });
      return;
    }

    const paymentMethod = req.body?.paymentMethod as PaymentMethod;
    if (!['takapulse', 'bkash', 'nagad', 'rocket', 'wallet'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Choose a valid payment method.' });
      return;
    }

    const currentUser = req.auth ? users.find((u) => u.id === req.auth?.sub) : null;
    const buyerName = String(req.body?.buyerName || currentUser?.fullName || '').trim();
    const buyerEmail = String(req.body?.buyerEmail || currentUser?.email || '').trim().toLowerCase();
    const buyerPhone = String(req.body?.buyerPhone || currentUser?.phone || '').trim();
    if (buyerName.length < 2 || !buyerEmail.includes('@') || buyerPhone.length < 8) {
      res.status(400).json({ error: 'Enter your name, email, and a valid mobile number.' });
      return;
    }

    const inviteEmail =
      plan.deliveryType === 'invite_slot'
        ? String(req.body?.inviteEmail || buyerEmail).trim().toLowerCase()
        : null;
    if (plan.deliveryType === 'invite_slot' && (!inviteEmail || !inviteEmail.includes('@'))) {
      res.status(400).json({ error: 'Enter a valid personal email to receive the family invite.' });
      return;
    }

    const senderNumber = String(req.body?.senderNumber || buyerPhone).trim();
    const rawTrxId = String(req.body?.trxId || '').trim().toUpperCase();
    const trxId = paymentMethod === 'wallet' ? `WLT${Date.now().toString().slice(-7)}` : rawTrxId;

    if (paymentMethod !== 'wallet') {
      if (trxId.length < 6 || trxId.length > 24 || !/^[A-Z0-9-]+$/.test(trxId)) {
        res.status(400).json({ error: 'Enter a valid Transaction ID (6–24 letters/numbers).' });
        return;
      }
      if (orders.some((o) => o.trxId === trxId)) {
        res.status(409).json({ error: 'This TrxID has already been submitted.' });
        return;
      }
    }

    const bundleId = req.body?.bundleId ? String(req.body.bundleId).trim() : null;
    const bundle = bundleId ? bundles.find((b) => b.id === bundleId && b.active) || null : null;
    const baseAmountBdt = bundle ? bundle.bundlePriceBdt : plan.priceBdt;

    const rawCouponCode = req.body?.couponCode ? String(req.body.couponCode).trim().toUpperCase() : '';
    let discountBdt = 0;
    let appliedCouponRecord: CouponRecord | null = null;
    let payableAmountBdt = baseAmountBdt;
    if (rawCouponCode) {
      const check = evaluateCoupon(rawCouponCode, baseAmountBdt);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      appliedCouponRecord = check.coupon;
      discountBdt = check.discountBdt;
      payableAmountBdt = check.finalAmountBdt;
    }

    const orderId = `ord_${crypto.randomUUID()}`;
    const orderNumber = `PD-${Math.floor(100000 + Math.random() * 899999)}`;
    const nowIso = new Date().toISOString();

    let paymentStatus: OrderRecord['paymentStatus'] = 'pending_verification';
    let fulfillmentStatus: OrderRecord['fulfillmentStatus'] = 'awaiting_payment';
    let deliveredStockId: string | null = null;
    let deliveredEmail: string | null = null;
    let deliveredSecret: string | null = null;
    let deliveredNotes: string | null = null;
    let expiresAt: string | null = null;
    let warrantyUntil: string | null = null;

    if (paymentMethod === 'wallet') {
      if (!currentUser) {
        res.status(401).json({ error: 'Please sign in to pay using Wallet balance.' });
        return;
      }
      if (currentUser.walletBalanceBdt < payableAmountBdt) {
        res.status(400).json({ error: 'Insufficient wallet balance. Top up via bKash, Nagad, or Rocket.' });
        return;
      }
      currentUser.walletBalanceBdt -= payableAmountBdt;
      paymentStatus = 'paid';
      expiresAt = daysFromNowIso(plan.durationMonths * 30);
      warrantyUntil = daysFromNowIso(plan.warrantyDays);

      if (plan.deliveryType === 'instant_stock') {
        const stock = claimNextStock(plan.id, orderId, currentUser.id);
        if (stock) {
          fulfillmentStatus = 'active';
          deliveredStockId = stock.id;
          deliveredEmail = stock.payloadEmail;
          deliveredSecret = stock.payloadSecret;
          deliveredNotes = stock.notes;
        } else {
          fulfillmentStatus = 'pending_invite';
        }
      } else {
        plan.manualSlotQuota = Math.max(0, plan.manualSlotQuota - 1);
        fulfillmentStatus = 'pending_invite';
      }
    }

    if (appliedCouponRecord) {
      appliedCouponRecord.usedCount += 1;
    }

    const order: OrderRecord = {
      id: orderId,
      orderNumber,
      userId: currentUser?.id || null,
      buyerName,
      buyerEmail,
      buyerPhone,
      productId: product.id,
      planId: plan.id,
      productName: bundle ? bundle.name : product.name,
      planLabel: bundle ? 'Combo Bundle' : plan.label,
      deliveryType: plan.deliveryType,
      inviteEmail,
      amountBdt: payableAmountBdt,
      discountBdt,
      couponCode: appliedCouponRecord?.code || null,
      bundleId: bundle?.id || null,
      paymentMethod,
      senderNumber: paymentMethod === 'wallet' ? null : senderNumber,
      trxId,
      paymentStatus,
      fulfillmentStatus,
      deliveredStockId,
      deliveredEmail,
      deliveredSecret,
      deliveredNotes,
      warrantyUntil,
      expiresAt,
      renewedFromOrderId: req.body?.renewedFromOrderId ? String(req.body.renewedFromOrderId) : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    orders.unshift(order);

    transactions.unshift({
      id: `txn_${crypto.randomUUID()}`,
      userId: currentUser?.id || null,
      orderId,
      buyerEmail,
      type: 'order_payment',
      method: paymentMethod,
      amountBdt: payableAmountBdt,
      senderNumber: paymentMethod === 'wallet' ? null : senderNumber,
      trxId,
      status: paymentStatus === 'paid' ? 'verified' : 'pending',
      createdAt: nowIso,
      verifiedAt: paymentStatus === 'paid' ? nowIso : null,
    });

    res.status(201).json({
      order,
      walletBalanceBdt: currentUser?.walletBalanceBdt ?? null,
    });
  });

  // Central TakaPulse Payment Gateway (server-side proxy to POST /api/v1/payment/create)
  app.post('/api/payments/takapulse/create', async (req: AuthedRequest, res) => {
    const planId = String(req.body?.planId || '').trim();
    const plan = plans.find((p) => p.id === planId && p.active);
    const product = plan ? products.find((pr) => pr.id === plan.productId && pr.active) : null;
    if (!plan || !product) {
      res.status(404).json({ error: 'Selected plan is currently unavailable.' });
      return;
    }

    const currentUser = req.auth ? users.find((u) => u.id === req.auth?.sub) : null;
    const buyerName = String(req.body?.buyerName || currentUser?.fullName || '').trim();
    const buyerEmail = String(req.body?.buyerEmail || currentUser?.email || '').trim().toLowerCase();
    const buyerPhone = String(req.body?.buyerPhone || currentUser?.phone || '').trim();
    if (buyerName.length < 2 || !buyerEmail.includes('@') || buyerPhone.length < 8) {
      res.status(400).json({ error: 'Enter your name, email, and a valid mobile number.' });
      return;
    }

    const inviteEmail =
      plan.deliveryType === 'invite_slot'
        ? String(req.body?.inviteEmail || buyerEmail).trim().toLowerCase()
        : null;
    if (plan.deliveryType === 'invite_slot' && (!inviteEmail || !inviteEmail.includes('@'))) {
      res.status(400).json({ error: 'Enter a valid personal email to receive your Gmail invite.' });
      return;
    }

    const bundleId = req.body?.bundleId ? String(req.body.bundleId).trim() : null;
    const bundle = bundleId ? bundles.find((b) => b.id === bundleId && b.active) || null : null;
    const baseAmountBdt = bundle ? bundle.bundlePriceBdt : plan.priceBdt;

    const rawCouponCode = req.body?.couponCode ? String(req.body.couponCode).trim().toUpperCase() : '';
    let discountBdt = 0;
    let appliedCouponRecord: CouponRecord | null = null;
    let payableAmountBdt = baseAmountBdt;
    if (rawCouponCode) {
      const check = evaluateCoupon(rawCouponCode, baseAmountBdt);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      appliedCouponRecord = check.coupon;
      discountBdt = check.discountBdt;
      payableAmountBdt = check.finalAmountBdt;
    }

    const takaPulse = await getEffectiveTakaPulseConfig();
    const orderId = `ord_${crypto.randomUUID()}`;
    const orderNumber = `PD-${Math.floor(100000 + Math.random() * 899999)}`;
    const nowIso = new Date().toISOString();

    if (!takaPulse.enabled) {
      res.status(503).json({
        error:
          'Online TakaPulse checkout is currently disabled. Please pay using bKash, Nagad, Rocket, or Wallet balance below.',
        gatewayConfigured: false,
      });
      return;
    }

    if (!takaPulse.baseUrl || !takaPulse.brandKey) {
      res.status(503).json({
        error:
          'Online TakaPulse checkout is not configured yet. Set the App Base URL and Brand Key in Admin Settings or pay via bKash, Nagad, Rocket, or Wallet below.',
        gatewayConfigured: false,
      });
      return;
    }

    const urlCheck = normalizeAndValidateTakaPulseUrl(takaPulse.baseUrl);
    if (!urlCheck.ok || !urlCheck.url) {
      res.status(500).json({ error: 'Invalid TakaPulse App Base URL configured on the server.' });
      return;
    }

    const appOrigin = resolveRequestOrigin(req);

    let gatewayData: Record<string, unknown> = {};
    try {
      const endpoint = `${urlCheck.url}/api/v1/payment/create`;
      const gwRes = await fetch(endpoint, {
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
          amount: payableAmountBdt,
          currency: 'BDT',
          customer_name: buyerName,
          customer_email: buyerEmail,
          customer_phone: buyerPhone,
          product_name: bundle ? bundle.name : `${product.name} (${plan.label})`,
          success_url: `${appOrigin}/orders?order=${encodeURIComponent(orderNumber)}`,
          cancel_url: `${appOrigin}/pay?plan=${encodeURIComponent(plan.id)}`,
          webhook_url: `${appOrigin}/api/webhooks/takapulse`,
          metadata: {
            plan_id: plan.id,
            bundle_id: bundle?.id || null,
            coupon_code: appliedCouponRecord?.code || null,
            delivery_type: plan.deliveryType,
            invite_email: inviteEmail,
          },
        }),
        signal: AbortSignal.timeout(10000),
      });
      gatewayData = (await gwRes.json().catch(() => ({}))) as Record<string, unknown>;
      if (!gwRes.ok) {
        const message =
          typeof gatewayData.message === 'string'
            ? gatewayData.message
            : typeof gatewayData.error === 'string'
            ? gatewayData.error
            : `TakaPulse gateway error (${gwRes.status}).`;
        res.status(502).json({ error: message });
        return;
      }
    } catch {
      res.status(502).json({ error: 'Could not reach TakaPulse gateway. Please try again.' });
      return;
    }

    const rawUrl = String(
      gatewayData.payment_url || gatewayData.checkout_url || gatewayData.url || ''
    ).trim();
    let safePaymentUrl: string | null = null;
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          safePaymentUrl = parsed.toString();
        }
      } catch {
        safePaymentUrl = null;
      }
    }

    const gatewayRef = String(
      gatewayData.transaction_id || gatewayData.payment_id || gatewayData.invoice_id || orderNumber
    ).slice(0, 24);

    if (appliedCouponRecord) {
      appliedCouponRecord.usedCount += 1;
    }

    const order: OrderRecord = {
      id: orderId,
      orderNumber,
      userId: currentUser?.id || null,
      buyerName,
      buyerEmail,
      buyerPhone,
      productId: product.id,
      planId: plan.id,
      productName: bundle ? bundle.name : product.name,
      planLabel: bundle ? 'Combo Bundle' : plan.label,
      deliveryType: plan.deliveryType,
      inviteEmail,
      amountBdt: payableAmountBdt,
      discountBdt,
      couponCode: appliedCouponRecord?.code || null,
      bundleId: bundle?.id || null,
      paymentMethod: 'takapulse',
      senderNumber: buyerPhone,
      trxId: gatewayRef,
      paymentStatus: 'pending_verification',
      fulfillmentStatus: 'awaiting_payment',
      deliveredStockId: null,
      deliveredEmail: null,
      deliveredSecret: null,
      deliveredNotes: null,
      warrantyUntil: null,
      expiresAt: null,
      renewedFromOrderId: req.body?.renewedFromOrderId ? String(req.body.renewedFromOrderId) : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    orders.unshift(order);

    transactions.unshift({
      id: `txn_${crypto.randomUUID()}`,
      userId: currentUser?.id || null,
      orderId,
      buyerEmail,
      type: 'order_payment',
      method: 'takapulse',
      amountBdt: payableAmountBdt,
      senderNumber: buyerPhone,
      trxId: gatewayRef,
      status: 'pending',
      createdAt: nowIso,
      verifiedAt: null,
    });

    res.status(201).json({
      order,
      paymentUrl: safePaymentUrl,
      gatewayReference: gatewayRef,
      gatewayConfigured: true,
    });
  });

  // TakaPulse Webhook callback (reads takapulse_brand_key dynamically, env fallback if empty)
  const handleTakaPulseWebhook = async (req: Request, res: Response) => {
    const takaPulse = await getEffectiveTakaPulseConfig();
    const expectedKey = takaPulse.brandKey;
    if (!expectedKey) {
      res.status(503).json({ error: 'TakaPulse webhook Brand Key is not configured.' });
      return;
    }
    const provided =
      String(req.headers['x-brand-key'] || '').trim() ||
      String(req.headers['x-api-key'] || '').trim() ||
      String(req.headers['api-key'] || '').trim() ||
      String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expectedKey, 'utf8');
    if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Unauthorized webhook request.' });
      return;
    }

    const orderId = String(req.body?.order_id || '').trim();
    const orderNumber = String(req.body?.order_number || '').trim();
    const status = String(req.body?.status || '').toLowerCase();
    const order = orders.find((o) => o.id === orderId || (orderNumber && o.orderNumber === orderNumber));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    if (status === 'paid' || status === 'completed' || status === 'success') {
      if (order.paymentStatus !== 'paid') {
        const plan = plans.find((p) => p.id === order.planId);
        const nowIso = new Date().toISOString();
        order.paymentStatus = 'paid';
        order.expiresAt = daysFromNowIso((plan?.durationMonths || 1) * 30);
        order.warrantyUntil = daysFromNowIso(plan?.warrantyDays || 30);
        if (req.body?.trx_id) {
          order.trxId = String(req.body.trx_id).trim().toUpperCase();
        }
        if (order.deliveryType === 'instant_stock') {
          const stock = claimNextStock(order.planId, order.id, order.userId);
          if (stock) {
            order.deliveredStockId = stock.id;
            order.deliveredEmail = stock.payloadEmail;
            order.deliveredSecret = stock.payloadSecret;
            order.deliveredNotes = stock.notes;
            order.fulfillmentStatus = 'active';
          } else {
            order.fulfillmentStatus = 'pending_invite';
          }
        } else {
          if (plan) plan.manualSlotQuota = Math.max(0, plan.manualSlotQuota - 1);
          order.fulfillmentStatus = 'pending_invite';
        }
        order.updatedAt = nowIso;
        const txn = transactions.find((t) => t.orderId === order.id);
        if (txn) {
          txn.status = 'verified';
          txn.verifiedAt = nowIso;
        }
      }
    } else if (status === 'failed' || status === 'cancelled' || status === 'rejected') {
      order.paymentStatus = 'rejected';
      order.fulfillmentStatus = 'cancelled';
      order.updatedAt = new Date().toISOString();
    }

    res.json({ ok: true, orderNumber: order.orderNumber, paymentStatus: order.paymentStatus });
  };

  app.post('/api/webhooks/takapulse', handleTakaPulseWebhook);
  app.post('/api/payments/takapulse/webhook', handleTakaPulseWebhook);

  // Wallet Top-up & Buyer Transactions
  app.get('/api/user/transactions', requireBuyerOrAdmin, (req: AuthedRequest, res) => {
    const email = (req.auth?.email || '').toLowerCase();
    const list = transactions.filter(
      (t) => t.userId === req.auth?.sub || (t.buyerEmail || '').toLowerCase() === email
    );
    res.json({ transactions: list });
  });

  app.post('/api/wallet/topup', requireBuyerOrAdmin, (req: AuthedRequest, res) => {
    const user = users.find((u) => u.id === req.auth?.sub);
    if (!user) {
      res.status(401).json({ error: 'Buyer sign-in required for wallet top-up.' });
      return;
    }
    const method = req.body?.method as PaymentMethod;
    const amountBdt = Math.round(Number(req.body?.amountBdt || 0));
    const senderNumber = String(req.body?.senderNumber || '').trim();
    const trxId = String(req.body?.trxId || '').trim().toUpperCase();

    if (!['bkash', 'nagad', 'rocket'].includes(method)) {
      res.status(400).json({ error: 'Select bKash, Nagad, or Rocket.' });
      return;
    }
    if (amountBdt < 100 || amountBdt > 50000) {
      res.status(400).json({ error: 'Top-up amount must be between ৳100 and ৳50,000.' });
      return;
    }
    if (trxId.length < 6 || trxId.length > 24 || transactions.some((t) => t.trxId === trxId)) {
      res.status(400).json({ error: 'Enter a unique valid TrxID.' });
      return;
    }

    const txn: TransactionRecord = {
      id: `txn_${crypto.randomUUID()}`,
      userId: user.id,
      orderId: null,
      buyerEmail: user.email,
      type: 'wallet_topup',
      method,
      amountBdt,
      senderNumber,
      trxId,
      status: 'pending',
      createdAt: new Date().toISOString(),
      verifiedAt: null,
    };
    transactions.unshift(txn);
    res.status(201).json({ transaction: txn });
  });

  // Warranty / Replacement Request
  app.post('/api/warranties', (req: AuthedRequest, res) => {
    const orderId = String(req.body?.orderId || '').trim();
    const rawIssue = String(req.body?.issueType || 'other').trim();
    const validIssues: WarrantyIssueType[] = [
      'invite_not_received',
      'login_issue',
      'plan_ended_early',
      'profile_pin_issue',
      'key_error',
      'other',
    ];
    const issueType: WarrantyIssueType = validIssues.includes(rawIssue as WarrantyIssueType)
      ? (rawIssue as WarrantyIssueType)
      : 'other';
    const note = String(req.body?.reason || req.body?.note || '').trim();
    const reason = note || issueType.replace(/_/g, ' ');
    const order = orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const requesterEmail = String(req.auth?.email || req.body?.buyerEmail || '').trim().toLowerCase();
    if (!requesterEmail || requesterEmail !== order.buyerEmail.toLowerCase()) {
      res.status(403).json({ error: 'Only the order owner can request a replacement.' });
      return;
    }
    const existingOpen = warrantyClaims.find((w) => w.orderId === order.id && w.status === 'open');
    if (existingOpen) {
      res.status(409).json({ error: 'A replacement request is already open for this order.' });
      return;
    }

    const claim: WarrantyClaimRecord = {
      id: `wcl_${crypto.randomUUID()}`,
      orderId: order.id,
      userId: order.userId,
      buyerEmail: order.buyerEmail,
      issueType,
      reason,
      status: 'open',
      resolutionNote: null,
      replacementStockId: null,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    };
    warrantyClaims.unshift(claim);
    res.status(201).json({ claim });
  });

  // =====================================================================
  // Admin Setup / Claim & Sign-in
  // =====================================================================
  app.get('/api/admin/status', (_req, res) => {
    const envLocked = (process.env.ADMIN_PASSCODE || '').trim().length > 0;
    res.json({
      configured: isAdminPasscodeConfigured(),
      envLocked,
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    if (isAdminPasscodeConfigured()) {
      res.status(409).json({ error: 'Admin password is already configured. Please sign in.' });
      return;
    }
    const passcode = String(req.body?.passcode || '');
    if (passcode.length < 8) {
      res.status(400).json({ error: 'Choose an admin password with at least 8 characters.' });
      return;
    }
    claimedAdminPasscodeHash = hashPassword(passcode);
    const token = signToken({
      sub: 'admin_console',
      role: 'admin',
      email: settings.supportEmail,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
    });
    res.status(201).json({
      token,
      user: {
        id: 'admin_console',
        email: settings.supportEmail,
        phone: null,
        fullName: 'Store Admin',
        role: 'admin',
        walletBalanceBdt: 0,
        locale: 'en',
      },
    });
  });

  app.post('/api/admin/login', (req, res) => {
    if (!isAdminPasscodeConfigured()) {
      res.status(400).json({ error: 'Set up your admin password first.' });
      return;
    }
    const passcode = String(req.body?.passcode || '');
    if (!verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }
    const token = signToken({
      sub: 'admin_console',
      role: 'admin',
      email: settings.supportEmail,
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
    });
    res.json({
      token,
      user: {
        id: 'admin_console',
        email: settings.supportEmail,
        phone: null,
        fullName: 'Store Admin',
        role: 'admin',
        walletBalanceBdt: 0,
        locale: 'en',
      },
    });
  });

  // Protected Admin Routes
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const totalRevenueBdt = orders
      .filter((o) => o.paymentStatus === 'paid')
      .reduce((sum, o) => sum + o.amountBdt, 0);
    const pendingPaymentsCount = orders.filter((o) => o.paymentStatus === 'pending_verification').length;
    const pendingInvitesCount = orders.filter((o) => o.fulfillmentStatus === 'pending_invite').length;
    const activeOrdersCount = orders.filter((o) => o.fulfillmentStatus === 'active').length;
    const openWarrantiesCount = warrantyClaims.filter((w) => w.status === 'open').length;
    const availableStockCount = stockItems.filter((s) => s.status === 'available').length;
    const waitingStockAlertsCount = stockAlerts.filter((a) => a.status === 'waiting').length;

    const now = Date.now();
    const expiringSoonOrders = orders.filter((o) => {
      if (!o.expiresAt || o.paymentStatus !== 'paid') return false;
      const diffDays = (new Date(o.expiresAt).getTime() - now) / 86_400_000;
      return diffDays >= -2 && diffDays <= 7;
    });

    const lowStockPlans = plans
      .filter((p) => p.active)
      .map((p) => {
        const serialized = serializePlan(p);
        const prod = products.find((pr) => pr.id === p.productId);
        return { ...serialized, productName: prod?.name || 'Product' };
      })
      .filter((p) => p.effectiveStock <= 2);

    res.json({
      totalRevenueBdt,
      pendingPaymentsCount,
      pendingInvitesCount,
      activeOrdersCount,
      openWarrantiesCount,
      availableStockCount,
      waitingStockAlertsCount,
      expiringSoonOrders,
      lowStockPlans,
    });
  });

  app.get('/api/admin/orders', requireAdmin, (_req, res) => {
    res.json({ orders });
  });

  app.post('/api/admin/orders/:id/approve', requireAdmin, (req, res) => {
    const order = orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const plan = plans.find((p) => p.id === order.planId);
    const nowIso = new Date().toISOString();

    if (order.deliveryType === 'instant_stock') {
      const stock = claimNextStock(order.planId, order.id, order.userId);
      if (!stock) {
        res.status(409).json({
          error: 'No available stock in Vault for this plan. Add credentials/keys first.',
        });
        return;
      }
      order.deliveredStockId = stock.id;
      order.deliveredEmail = stock.payloadEmail;
      order.deliveredSecret = stock.payloadSecret;
      order.deliveredNotes = stock.notes;
      order.fulfillmentStatus = 'active';
    } else {
      if (plan) {
        plan.manualSlotQuota = Math.max(0, plan.manualSlotQuota - 1);
      }
      order.fulfillmentStatus = 'pending_invite';
    }

    order.paymentStatus = 'paid';
    order.expiresAt = daysFromNowIso((plan?.durationMonths || 1) * 30);
    order.warrantyUntil = daysFromNowIso(plan?.warrantyDays || 30);
    order.updatedAt = nowIso;

    const txn = transactions.find((t) => t.orderId === order.id);
    if (txn) {
      txn.status = 'verified';
      txn.verifiedAt = nowIso;
    }
    res.json({ order });
  });

  app.post('/api/admin/orders/:id/reject', requireAdmin, (req, res) => {
    const order = orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    order.paymentStatus = 'rejected';
    order.fulfillmentStatus = 'cancelled';
    order.updatedAt = new Date().toISOString();
    const txn = transactions.find((t) => t.orderId === order.id);
    if (txn) txn.status = 'rejected';
    res.json({ order });
  });

  app.post('/api/admin/orders/:id/complete-invite', requireAdmin, (req, res) => {
    const order = orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const plan = plans.find((p) => p.id === order.planId);
    order.paymentStatus = 'paid';
    order.fulfillmentStatus = 'active';
    order.deliveredNotes = String(req.body?.note || 'Family invitation sent and confirmed.').trim();
    if (!order.expiresAt) {
      order.expiresAt = daysFromNowIso((plan?.durationMonths || 1) * 30);
      order.warrantyUntil = daysFromNowIso(plan?.warrantyDays || 30);
    }
    order.updatedAt = new Date().toISOString();
    res.json({ order });
  });

  app.post('/api/admin/orders/:id/replace', requireAdmin, (req, res) => {
    const order = orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const customSecret = String(req.body?.secret || '').trim();
    const customEmail = String(req.body?.email || '').trim();
    const note = String(req.body?.note || 'Warranty replacement issued.').trim();

    let replacementStockId: string | null = null;
    if (customSecret) {
      order.deliveredEmail = customEmail || null;
      order.deliveredSecret = customSecret;
      order.deliveredNotes = note;
    } else {
      const stock = claimNextStock(order.planId, order.id, order.userId);
      if (!stock) {
        res.status(409).json({
          error: 'No spare stock in Vault for this plan. Paste a manual replacement or add stock.',
        });
        return;
      }
      replacementStockId = stock.id;
      order.deliveredStockId = stock.id;
      order.deliveredEmail = stock.payloadEmail;
      order.deliveredSecret = stock.payloadSecret;
      order.deliveredNotes = note;
    }

    order.fulfillmentStatus = 'replaced';
    order.updatedAt = new Date().toISOString();

    for (const claim of warrantyClaims) {
      if (claim.orderId === order.id && claim.status === 'open') {
        claim.status = 'replaced';
        claim.resolutionNote = note;
        claim.replacementStockId = replacementStockId;
        claim.resolvedAt = new Date().toISOString();
      }
    }

    res.json({ order });
  });

  // Stock Vault
  app.get('/api/admin/stock', requireAdmin, (_req, res) => {
    const enriched = stockItems.map((s) => {
      const prod = products.find((p) => p.id === s.productId);
      const plan = plans.find((p) => p.id === s.planId);
      return {
        ...s,
        productName: prod?.name || 'Product',
        planLabel: plan?.label || 'Plan',
      };
    });
    const planSummary = plans.map((p) => {
      const prod = products.find((pr) => pr.id === p.productId);
      return {
        ...serializePlan(p),
        productName: prod?.name || 'Product',
        soldCount: stockItems.filter((s) => s.planId === p.id && s.status === 'sold').length,
      };
    });
    res.json({ stock: enriched, planSummary });
  });

  app.post('/api/admin/stock/bulk', requireAdmin, (req, res) => {
    const planId = String(req.body?.planId || '').trim();
    const plan = plans.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'Selected plan not found.' });
      return;
    }

    const itemType =
      req.body?.itemType === 'license_key' || req.body?.itemType === 'invite_slot'
        ? req.body.itemType
        : 'credential';

    // Handle invite slot quota bump cleanly
    if (plan.deliveryType === 'invite_slot' && req.body?.quotaAdd) {
      const add = Math.max(0, Math.round(Number(req.body.quotaAdd || 0)));
      plan.manualSlotQuota += add;
      res.status(201).json({ inserted: add, manualSlotQuota: plan.manualSlotQuota });
      return;
    }

    const rawLines = String(req.body?.rawLines || '');
    const parsedLines = rawLines
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (parsedLines.length === 0) {
      res.status(400).json({ error: 'Paste at least one credential or key line.' });
      return;
    }

    let inserted = 0;
    const nowIso = new Date().toISOString();
    for (const line of parsedLines) {
      // Support: "email:secret | note" or "email,secret" or raw "LICENSE-KEY"
      const [mainPart, notePart] = line.split('|').map((s) => s.trim());
      let payloadEmail: string | null = null;
      let payloadSecret = mainPart;
      if (itemType !== 'license_key') {
        const sepIdx = mainPart.includes(':') ? mainPart.indexOf(':') : mainPart.indexOf(',');
        if (sepIdx > 0) {
          payloadEmail = mainPart.slice(0, sepIdx).trim();
          payloadSecret = mainPart.slice(sepIdx + 1).trim();
        }
      }
      if (!payloadSecret) continue;
      stockItems.unshift({
        id: `stk_${crypto.randomUUID()}`,
        planId: plan.id,
        productId: plan.productId,
        itemType,
        payloadEmail,
        payloadSecret,
        notes: notePart || null,
        status: 'available',
        orderId: null,
        assignedToUserId: null,
        soldAt: null,
        createdAt: nowIso,
      });
      inserted += 1;
    }
    res.status(201).json({ inserted });
  });

  app.delete('/api/admin/stock/:id', requireAdmin, (req, res) => {
    const idx = stockItems.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Stock item not found.' });
      return;
    }
    if (stockItems[idx].status === 'sold') {
      res.status(400).json({ error: 'Sold stock items cannot be deleted.' });
      return;
    }
    stockItems.splice(idx, 1);
    res.json({ ok: true });
  });

  // Catalog Manager
  app.get('/api/admin/catalog', requireAdmin, (_req, res) => {
    res.json({
      products: products
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((p) => serializeProduct(p, true)),
    });
  });

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const name = String(req.body?.name || '').trim();
    const tagline = String(req.body?.tagline || '').trim();
    const category = (['ai', 'ott', 'saas', 'license'].includes(req.body?.category)
      ? req.body.category
      : 'ai') as Category;
    const deliveryType: DeliveryType =
      req.body?.deliveryType === 'invite_slot' ? 'invite_slot' : 'instant_stock';
    const warrantyDays = Math.max(1, Math.round(Number(req.body?.warrantyDays || 30)));
    const priceBdt = Math.max(10, Math.round(Number(req.body?.priceBdt || 350)));
    const durationMonths = Math.max(1, Math.round(Number(req.body?.durationMonths || 1)));

    if (name.length < 2) {
      res.status(400).json({ error: 'Product name is required.' });
      return;
    }

    const id = `prod_${crypto.randomUUID().slice(0, 8)}`;
    const slug = `${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${id.slice(-4)}`;

    const mediaByCat: Record<Category, string> = {
      ai: 'card_google_ai_1797687076899.jpg',
      ott: 'card_streaming_ott_1797687081323.jpg',
      saas: 'card_saas_productivity_1797687082088.jpg',
      license: 'card_cloud_license_1797687097455.jpg',
    };

    const newProduct: ProductRecord = {
      id,
      slug,
      category,
      name,
      tagline: tagline || 'Verified digital subscription with local BDT checkout.',
      description: String(req.body?.description || tagline || name).trim(),
      deliveryType,
      warrantyLabel: String(req.body?.warrantyLabel || `${warrantyDays}-day warranty`).trim(),
      warrantyDays,
      mediaPath: mediaByCat[category],
      featured: false,
      active: true,
      sortOrder: products.length + 1,
      instructionsEn: String(
        req.body?.instructionsEn ||
          (deliveryType === 'invite_slot'
            ? 'Submit your personal email during checkout to receive your invite.'
            : 'Copy your delivered credentials from Orders right after payment verification.')
      ).trim(),
      instructionsBn: String(
        req.body?.instructionsBn ||
          'চেকআউটের পর অর্ডার পেজে আপনার অ্যাক্সেস তথ্য ও ওয়ারেন্টি বিবরণ দেখতে পাবেন।'
      ).trim(),
    };
    products.push(newProduct);

    const newPlan: PlanRecord = {
      id: `plan_${crypto.randomUUID().slice(0, 8)}`,
      productId: id,
      label:
        String(req.body?.planLabel || '').trim() ||
        `${durationMonths} ${durationMonths === 1 ? 'Month' : 'Months'} Plan`,
      durationMonths,
      durationLabel: `${durationMonths} ${durationMonths === 1 ? 'Month' : 'Months'}`,
      priceBdt,
      comparePriceBdt: req.body?.comparePriceBdt ? Number(req.body.comparePriceBdt) : null,
      warrantyDays,
      deliveryType,
      manualSlotQuota: deliveryType === 'invite_slot' ? Math.max(0, Number(req.body?.manualSlotQuota || 10)) : 0,
      active: true,
      sortOrder: 1,
    };
    plans.push(newPlan);

    res.status(201).json({ product: serializeProduct(newProduct, true) });
  });

  app.patch('/api/admin/products/:id', requireAdmin, (req, res) => {
    const product = products.find((p) => p.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) product.name = req.body.name.trim();
    if (typeof req.body?.tagline === 'string') product.tagline = req.body.tagline.trim();
    if (typeof req.body?.description === 'string') product.description = req.body.description.trim();
    if (['ai', 'ott', 'saas', 'license'].includes(req.body?.category)) product.category = req.body.category;
    if (['instant_stock', 'invite_slot'].includes(req.body?.deliveryType)) {
      product.deliveryType = req.body.deliveryType;
    }
    if (typeof req.body?.warrantyLabel === 'string') product.warrantyLabel = req.body.warrantyLabel.trim();
    if (typeof req.body?.warrantyDays === 'number' && req.body.warrantyDays > 0) {
      product.warrantyDays = Math.round(req.body.warrantyDays);
    }
    if (typeof req.body?.active === 'boolean') product.active = req.body.active;
    res.json({ product: serializeProduct(product, true) });
  });

  app.post('/api/admin/plans', requireAdmin, (req, res) => {
    const product = products.find((p) => p.id === req.body?.productId);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const durationMonths = Math.max(1, Math.round(Number(req.body?.durationMonths || 1)));
    const priceBdt = Math.max(10, Math.round(Number(req.body?.priceBdt || 300)));
    const deliveryType: DeliveryType =
      req.body?.deliveryType === 'invite_slot' ? 'invite_slot' : product.deliveryType;
    const plan: PlanRecord = {
      id: `plan_${crypto.randomUUID().slice(0, 8)}`,
      productId: product.id,
      label: String(req.body?.label || `${durationMonths} Months Plan`).trim(),
      durationMonths,
      durationLabel: `${durationMonths} ${durationMonths === 1 ? 'Month' : 'Months'}`,
      priceBdt,
      comparePriceBdt: req.body?.comparePriceBdt ? Number(req.body.comparePriceBdt) : null,
      warrantyDays: Math.max(1, Math.round(Number(req.body?.warrantyDays || product.warrantyDays))),
      deliveryType,
      manualSlotQuota: deliveryType === 'invite_slot' ? Math.max(0, Number(req.body?.manualSlotQuota || 10)) : 0,
      active: true,
      sortOrder: plans.filter((p) => p.productId === product.id).length + 1,
    };
    plans.push(plan);
    res.status(201).json({ plan: serializePlan(plan) });
  });

  app.patch('/api/admin/plans/:id', requireAdmin, (req, res) => {
    const plan = plans.find((p) => p.id === req.params.id);
    if (!plan) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }
    if (typeof req.body?.label === 'string' && req.body.label.trim()) plan.label = req.body.label.trim();
    if (typeof req.body?.priceBdt === 'number' && req.body.priceBdt > 0) {
      plan.priceBdt = Math.round(req.body.priceBdt);
    }
    if (typeof req.body?.durationMonths === 'number' && req.body.durationMonths >= 1) {
      plan.durationMonths = Math.round(req.body.durationMonths);
      plan.durationLabel = `${plan.durationMonths} ${plan.durationMonths === 1 ? 'Month' : 'Months'}`;
    }
    if (typeof req.body?.warrantyDays === 'number' && req.body.warrantyDays >= 1) {
      plan.warrantyDays = Math.round(req.body.warrantyDays);
    }
    if (['instant_stock', 'invite_slot'].includes(req.body?.deliveryType)) {
      plan.deliveryType = req.body.deliveryType;
    }
    if (typeof req.body?.manualSlotQuota === 'number' && req.body.manualSlotQuota >= 0) {
      plan.manualSlotQuota = Math.round(req.body.manualSlotQuota);
    }
    if (typeof req.body?.active === 'boolean') plan.active = req.body.active;
    res.json({ plan: serializePlan(plan) });
  });

  // Transactions & Warranties & Settings
  app.get('/api/admin/transactions', requireAdmin, (_req, res) => {
    res.json({ transactions });
  });

  app.post('/api/admin/transactions/:id/approve', requireAdmin, (req, res) => {
    const txn = transactions.find((t) => t.id === req.params.id);
    if (!txn) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    if (txn.status === 'verified') {
      res.json({ transaction: txn });
      return;
    }
    txn.status = 'verified';
    txn.verifiedAt = new Date().toISOString();
    if (txn.type === 'wallet_topup' && txn.userId) {
      const user = users.find((u) => u.id === txn.userId);
      if (user) user.walletBalanceBdt += txn.amountBdt;
    }
    res.json({ transaction: txn });
  });

  app.get('/api/admin/warranties', requireAdmin, (_req, res) => {
    const enriched = warrantyClaims.map((w) => {
      const ord = orders.find((o) => o.id === w.orderId);
      const availableStock = ord
        ? stockItems.filter((s) => s.planId === ord.planId && s.status === 'available').length
        : 0;
      return {
        ...w,
        orderNumber: ord?.orderNumber || '—',
        productName: ord?.productName || 'Order',
        planLabel: ord?.planLabel || '',
        planId: ord?.planId || '',
        deliveryType: ord?.deliveryType || 'instant_stock',
        availableStock,
      };
    });
    res.json({ warranties: enriched });
  });

  app.post('/api/admin/warranties/:id/resolve', requireAdmin, (req, res) => {
    const claim = warrantyClaims.find((w) => w.id === req.params.id);
    if (!claim) {
      res.status(404).json({ error: 'Warranty claim not found.' });
      return;
    }
    claim.status = 'resolved';
    claim.resolutionNote = String(req.body?.note || 'Resolved and confirmed active.').trim();
    claim.resolvedAt = new Date().toISOString();
    res.json({ claim });
  });

  app.post('/api/admin/warranties/:id/decline', requireAdmin, (req, res) => {
    const claim = warrantyClaims.find((w) => w.id === req.params.id);
    if (!claim) {
      res.status(404).json({ error: 'Warranty claim not found.' });
      return;
    }
    claim.status = 'declined';
    claim.resolutionNote = String(req.body?.note || 'Outside warranty coverage guidelines.').trim();
    claim.resolvedAt = new Date().toISOString();
    res.json({ claim });
  });

  // Admin Coupons
  app.get('/api/admin/coupons', requireAdmin, (_req, res) => {
    res.json({ coupons });
  });

  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const discountType = req.body?.discountType === 'flat' ? 'flat' : 'percent';
    const discountValue = Number(req.body?.discountValue || 0);
    const minOrderBdt = Math.max(0, Math.round(Number(req.body?.minOrderBdt || 0)));
    const expiresAt = req.body?.expiresAt ? String(req.body.expiresAt) : null;

    if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
      res.status(400).json({ error: 'Use 3–20 letters or numbers for the promo code.' });
      return;
    }
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      res.status(400).json({ error: 'Enter a valid discount value.' });
      return;
    }
    if (discountType === 'percent' && discountValue > 80) {
      res.status(400).json({ error: 'Percentage discount cannot exceed 80%.' });
      return;
    }
    if (coupons.some((c) => c.code === code)) {
      res.status(409).json({ error: 'A promo code with this name already exists.' });
      return;
    }

    const coupon: CouponRecord = {
      id: `cpn_${crypto.randomUUID()}`,
      code,
      discountType,
      discountValue: Math.round(discountValue),
      minOrderBdt,
      expiresAt,
      usedCount: 0,
      active: true,
      createdAt: new Date().toISOString(),
    };
    coupons.unshift(coupon);
    res.status(201).json({ coupon });
  });

  app.patch('/api/admin/coupons/:id', requireAdmin, (req, res) => {
    const coupon = coupons.find((c) => c.id === req.params.id);
    if (!coupon) {
      res.status(404).json({ error: 'Coupon not found.' });
      return;
    }
    if (typeof req.body?.active === 'boolean') {
      coupon.active = req.body.active;
    }
    res.json({ coupon });
  });

  // Admin Restock Alerts
  app.get('/api/admin/stock-alerts', requireAdmin, (_req, res) => {
    res.json({ stockAlerts });
  });

  app.patch('/api/admin/stock-alerts/:id/notify', requireAdmin, (req, res) => {
    const alert = stockAlerts.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    alert.status = 'notified';
    res.json({ alert });
  });

  // Admin Branding Asset Upload (R2 prefix when configured, or validated data-URI fallback)
  app.post('/api/admin/branding/upload', requireAdmin, (req, res) => {
    const target = req.body?.target === 'favicon' ? 'favicon' : 'logo';
    const dataUrl = String(req.body?.dataUrl || '').trim();
    const maxBytes = target === 'favicon' ? 128 * 1024 : 512 * 1024;
    const check = validateBrandingDataUrl(dataUrl, maxBytes);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    let finalUrl = check.normalized;
    if (R2_MEDIA_PREFIX) {
      const safeName = `branding/${target}_${Date.now()}.${check.ext}`;
      // Persist cloud path reference when centralized media storage is configured
      finalUrl = check.normalized || `${R2_MEDIA_PREFIX}/${safeName}`;
    }

    if (target === 'logo') {
      settings.logoUrl = finalUrl;
    } else {
      settings.faviconUrl = finalUrl;
    }
    res.json({ target, url: finalUrl });
  });

  app.get('/api/admin/payment-settings', requireAdmin, async (req, res) => {
    const takaPulse = await getEffectiveTakaPulseConfig();
    res.json({
      takapulse_enabled: takaPulse.takapulseEnabled,
      takapulse_base_url: takaPulse.savedUrl,
      has_brand_key: takaPulse.hasBrandKey,
      env_fallback_active: Boolean(
        !takaPulse.savedUrl && !takaPulse.hasBrandKey && takaPulse.baseUrl && takaPulse.brandKey
      ),
      webhook_url: `${resolveRequestOrigin(req)}/api/webhooks/takapulse`,
    });
  });

  app.post('/api/admin/payment-settings', requireAdmin, async (req, res) => {
    const rawEnabled = req.body?.takapulse_enabled;
    const enabledStr: '1' | '0' =
      rawEnabled === '1' || rawEnabled === true || rawEnabled === 1 ? '1' : '0';

    const rawBaseUrl =
      typeof req.body?.takapulse_base_url === 'string' ? req.body.takapulse_base_url : '';
    const urlCheck = normalizeAndValidateTakaPulseUrl(rawBaseUrl);
    if (!urlCheck.ok) {
      res.status(400).json({ error: urlCheck.error });
      return;
    }

    const newBrandKey =
      typeof req.body?.takapulse_brand_key === 'string' ? req.body.takapulse_brand_key.trim() : '';

    const currentConfig = await getEffectiveTakaPulseConfig();
    const effectiveUrl = urlCheck.url || (process.env.PAYMENT_GATEWAY_URL || '').trim();
    const effectiveHasKey = Boolean(
      newBrandKey || currentConfig.hasBrandKey || (process.env.PAYMENT_GATEWAY_API_KEY || '').trim()
    );

    if (enabledStr === '1' && !effectiveUrl) {
      res.status(400).json({ error: 'App Base URL is required to enable TakaPulse.' });
      return;
    }
    if (enabledStr === '1' && !effectiveHasKey) {
      res.status(400).json({ error: 'Brand Key is required to enable TakaPulse.' });
      return;
    }

    settings.takapulseEnabled = enabledStr;
    settings.takapulseBaseUrl = urlCheck.url;
    if (newBrandKey.length > 0) {
      settings.takapulseBrandKeyEnc = await encryptSecret(newBrandKey);
    }

    const updatedConfig = await getEffectiveTakaPulseConfig();
    res.json({
      ok: true,
      takapulse_enabled: updatedConfig.takapulseEnabled,
      takapulse_base_url: updatedConfig.savedUrl,
      has_brand_key: updatedConfig.hasBrandKey,
      env_fallback_active: Boolean(
        !updatedConfig.savedUrl &&
          !updatedConfig.hasBrandKey &&
          updatedConfig.baseUrl &&
          updatedConfig.brandKey
      ),
      webhook_url: `${resolveRequestOrigin(req)}/api/webhooks/takapulse`,
    });
  });

  app.get('/api/admin/settings', requireAdmin, async (req, res) => {
    res.json({
      settings: await buildPublicSettings(req),
    });
  });

  app.patch('/api/admin/settings', requireAdmin, async (req, res) => {
    if (typeof req.body?.storeName === 'string' && req.body.storeName.trim()) {
      settings.storeName = req.body.storeName.trim().slice(0, 60);
    }
    if (typeof req.body?.tagline === 'string') {
      settings.tagline = req.body.tagline.trim().slice(0, 140);
    }
    if (typeof req.body?.logoUrl === 'string' && isSafeBrandingAssetUrl(req.body.logoUrl)) {
      settings.logoUrl = req.body.logoUrl.trim();
    }
    if (typeof req.body?.faviconUrl === 'string' && isSafeBrandingAssetUrl(req.body.faviconUrl)) {
      settings.faviconUrl = req.body.faviconUrl.trim();
    }
    if (typeof req.body?.siteUrl === 'string') {
      const trimmed = req.body.siteUrl.trim();
      if (!trimmed) {
        settings.siteUrl = '';
      } else {
        const parsed = parseSafeSiteUrl(trimmed);
        if (!parsed) {
          res.status(400).json({ error: 'Enter a valid http:// or https:// site URL.' });
          return;
        }
        settings.siteUrl = parsed;
      }
    }
    if (typeof req.body?.bkashNumber === 'string' && req.body.bkashNumber.trim()) {
      settings.bkashNumber = req.body.bkashNumber.trim();
    }
    if (typeof req.body?.nagadNumber === 'string' && req.body.nagadNumber.trim()) {
      settings.nagadNumber = req.body.nagadNumber.trim();
    }
    if (typeof req.body?.rocketNumber === 'string' && req.body.rocketNumber.trim()) {
      settings.rocketNumber = req.body.rocketNumber.trim();
    }
    if (typeof req.body?.supportWhatsapp === 'string') {
      settings.supportWhatsapp = req.body.supportWhatsapp.trim();
    }
    if (typeof req.body?.supportEmail === 'string') {
      settings.supportEmail = req.body.supportEmail.trim();
    }
    if (typeof req.body?.googleLoginEnabled === 'boolean') {
      settings.googleLoginEnabled = req.body.googleLoginEnabled;
    }
    if (typeof req.body?.googleClientId === 'string') {
      settings.googleClientId = req.body.googleClientId.trim().slice(0, 200);
    }
    if (req.body?.clearGoogleSecret === true) {
      settings.googleClientSecretEnc = '';
    } else if (typeof req.body?.googleClientSecret === 'string' && req.body.googleClientSecret.trim()) {
      settings.googleClientSecretEnc = await encryptSecret(req.body.googleClientSecret.trim());
    }
    res.json({ settings: await buildPublicSettings(req) });
  });

  // Admin-only release update check & 1-click trigger
  const parseSafeMasterUrl = (raw?: string): string | null => {
    const trimmed = String(raw || '').trim().replace(/\/+$/, '');
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
    } catch {
      return null;
    }
  };

  app.get('/api/admin/check-update', requireAdmin, async (_req, res) => {
    const currentVersion = String(process.env.APP_VERSION || '1.0.0').trim() || '1.0.0';
    const slug = String(process.env.PACKAGE_SLUG || '').trim();
    const masterBaseUrl = parseSafeMasterUrl(process.env.MASTER_PANEL_URL);
    const canTrigger = Boolean(masterBaseUrl && String(process.env.DEPLOYMENT_UPDATE_TOKEN || '').trim());

    if (!masterBaseUrl || !slug) {
      res.json({
        update_available: false,
        current_version: currentVersion,
        latest_version: currentVersion,
        release_notes: '',
        can_trigger: false,
      });
      return;
    }

    try {
      const versionUrl = `${masterBaseUrl}/api/public/version?slug=${encodeURIComponent(slug)}&current=${encodeURIComponent(currentVersion)}`;
      const upstream = await fetch(versionUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3000),
      });

      if (!upstream.ok) {
        res.json({
          update_available: false,
          current_version: currentVersion,
          latest_version: currentVersion,
          release_notes: '',
          can_trigger: canTrigger,
        });
        return;
      }

      const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
      const latestVersion = String(data.latest_version || data.latestVersion || data.version || currentVersion).trim();
      const updateAvailable =
        Boolean(data.update_available ?? data.updateAvailable) ||
        (latestVersion.length > 0 && latestVersion !== currentVersion);
      const releaseNotes = String(data.release_notes || data.releaseNotes || data.notes || '').trim().slice(0, 400);

      res.json({
        update_available: updateAvailable,
        current_version: currentVersion,
        latest_version: latestVersion || currentVersion,
        release_notes: releaseNotes,
        can_trigger: canTrigger,
      });
    } catch {
      res.json({
        update_available: false,
        current_version: currentVersion,
        latest_version: currentVersion,
        release_notes: '',
        can_trigger: canTrigger,
      });
    }
  });

  app.post('/api/admin/trigger-update', requireAdmin, async (req, res) => {
    const currentVersion = String(process.env.APP_VERSION || '1.0.0').trim() || '1.0.0';
    const slug = String(process.env.PACKAGE_SLUG || '').trim();
    const masterBaseUrl = parseSafeMasterUrl(process.env.MASTER_PANEL_URL);
    const updateToken = String(process.env.DEPLOYMENT_UPDATE_TOKEN || '').trim();

    if (!masterBaseUrl || !updateToken) {
      res.status(503).json({ error: 'Automatic updates are not available for this site yet.' });
      return;
    }

    const requestedVersion =
      typeof req.body?.target_version === 'string'
        ? req.body.target_version.trim().slice(0, 32)
        : '';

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
        res.status(502).json({ error: 'Could not start the update right now. Please try again shortly.' });
        return;
      }

      res.json({
        ok: true,
        status: 'updating',
        message: 'Updating your site... Your data stays completely safe.',
      });
    } catch {
      res.status(502).json({ error: 'Could not start the update right now. Please try again shortly.' });
    }
  });

  // Mount Vite middlewares in development or serve static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res, next) => {
        if (req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PassDesk server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PassDesk server:', err);
  process.exit(1);
});

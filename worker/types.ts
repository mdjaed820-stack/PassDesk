import type { D1Database } from '@cloudflare/workers-types';

export type UserRole = 'buyer' | 'admin';

export interface AuthSessionUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: UserRole;
  walletBalanceBdt: number;
  locale: 'en' | 'bn';
}

export interface WorkerBindings {
  DB: D1Database;
  SESSION_SECRET: string;
  ADMIN_PASSCODE?: string;
  APP_DOMAIN?: string;
  R2_MEDIA_PREFIX?: string;
  CURRENCY_SYMBOL?: string;
  PAYMENT_GATEWAY_URL?: string;
  PAYMENT_GATEWAY_API_KEY?: string;
  APP_VERSION?: string;
  PACKAGE_SLUG?: string;
  MASTER_PANEL_URL?: string;
  DEPLOYMENT_UPDATE_TOKEN?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}

export interface WorkerVariables {
  user: AuthSessionUser | null;
  requestId: string;
}

/**
 * Explicit Hono v5 environment type used across every route handler:
 *   async (c: Context<HonoAppEnv>) => ...
 */
export interface HonoAppEnv {
  Bindings: WorkerBindings;
  Variables: WorkerVariables;
}

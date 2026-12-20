-- PassDesk Zero-Runtime-DDL Schema for Cloudflare D1 (SQLite)
-- Apply via: wrangler d1 migrations apply __D1_NAME__ --remote
-- Never execute CREATE TABLE / ALTER TABLE inside Worker API handlers.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT,
  full_name TEXT NOT NULL,
  avatar_url TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'buyer' CHECK (role IN ('buyer', 'admin')),
  wallet_balance_bdt INTEGER NOT NULL DEFAULT 0 CHECK (wallet_balance_bdt >= 0),
  locale TEXT NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'bn')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('ai', 'ott', 'saas', 'license')),
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  delivery_type TEXT NOT NULL CHECK (delivery_type IN ('instant_stock', 'invite_slot')),
  warranty_label TEXT NOT NULL,
  warranty_days INTEGER NOT NULL DEFAULT 30,
  media_path TEXT NOT NULL,
  featured INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  instructions_en TEXT NOT NULL DEFAULT '',
  instructions_bn TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  label TEXT NOT NULL,
  duration_months INTEGER NOT NULL CHECK (duration_months >= 1),
  duration_label TEXT NOT NULL,
  price_bdt INTEGER NOT NULL CHECK (price_bdt > 0),
  compare_price_bdt INTEGER,
  warranty_days INTEGER NOT NULL DEFAULT 30,
  delivery_type TEXT NOT NULL CHECK (delivery_type IN ('instant_stock', 'invite_slot')),
  manual_slot_quota INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS stock_items (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('credential', 'license_key', 'invite_slot')),
  payload_email TEXT,
  payload_secret TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'sold', 'defective')),
  order_id TEXT,
  assigned_to_user_id TEXT,
  sold_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  user_id TEXT,
  buyer_name TEXT NOT NULL,
  buyer_email TEXT NOT NULL,
  buyer_phone TEXT NOT NULL,
  product_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  plan_label TEXT NOT NULL,
  delivery_type TEXT NOT NULL CHECK (delivery_type IN ('instant_stock', 'invite_slot')),
  invite_email TEXT,
  amount_bdt INTEGER NOT NULL CHECK (amount_bdt > 0),
  discount_bdt INTEGER NOT NULL DEFAULT 0,
  coupon_code TEXT,
  bundle_id TEXT,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('takapulse', 'bkash', 'nagad', 'rocket', 'wallet')),
  sender_number TEXT,
  trx_id TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending_verification'
    CHECK (payment_status IN ('pending_verification', 'paid', 'rejected')),
  fulfillment_status TEXT NOT NULL DEFAULT 'awaiting_payment'
    CHECK (fulfillment_status IN ('awaiting_payment', 'pending_invite', 'active', 'expired', 'replaced', 'cancelled')),
  delivered_stock_id TEXT,
  delivered_email TEXT,
  delivered_secret TEXT,
  delivered_notes TEXT,
  warranty_until TEXT,
  expires_at TEXT,
  renewed_from_order_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
  FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  order_id TEXT,
  type TEXT NOT NULL CHECK (type IN ('order_payment', 'wallet_topup', 'refund')),
  method TEXT NOT NULL CHECK (method IN ('takapulse', 'bkash', 'nagad', 'rocket', 'wallet')),
  amount_bdt INTEGER NOT NULL,
  sender_number TEXT,
  trx_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  verified_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS warranty_claims (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  user_id TEXT,
  buyer_email TEXT NOT NULL,
  issue_type TEXT NOT NULL DEFAULT 'login_issue',
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'replaced', 'resolved', 'declined')),
  resolution_note TEXT,
  replacement_stock_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'flat')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  min_order_bdt INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  used_count INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_alerts (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  plan_id TEXT,
  email TEXT NOT NULL COLLATE NOCASE,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'notified')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bundles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  badge_label TEXT NOT NULL DEFAULT 'Popular',
  accent TEXT NOT NULL DEFAULT 'indigo' CHECK (accent IN ('indigo', 'violet')),
  items_json TEXT NOT NULL DEFAULT '[]',
  primary_plan_id TEXT NOT NULL,
  original_price_bdt INTEGER NOT NULL CHECK (original_price_bdt > 0),
  bundle_price_bdt INTEGER NOT NULL CHECK (bundle_price_bdt > 0),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (primary_plan_id) REFERENCES plans(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Performance indexes for D1 read efficiency
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_products_category_active ON products(category, active, sort_order);
CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
CREATE INDEX IF NOT EXISTS idx_plans_product_active ON plans(product_id, active, sort_order);
CREATE INDEX IF NOT EXISTS idx_stock_items_plan_status ON stock_items(plan_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_stock_items_order_id ON stock_items(order_id);
CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(payment_status, fulfillment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_expires_at ON orders(expires_at);
CREATE INDEX IF NOT EXISTS idx_orders_trx_id ON orders(trx_id);
CREATE INDEX IF NOT EXISTS idx_transactions_order_id ON transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_transactions_trx_id ON transactions(trx_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_warranty_claims_status ON warranty_claims(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coupons_code ON coupons(code);
CREATE INDEX IF NOT EXISTS idx_stock_alerts_status ON stock_alerts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bundles_active ON bundles(active);

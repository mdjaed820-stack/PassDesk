export type Locale = 'en' | 'bn';
export type ProductCategory = 'ai' | 'ott' | 'saas' | 'license';
export type DeliveryType = 'instant_stock' | 'invite_slot';
export type PaymentMethod = 'takapulse' | 'bkash' | 'nagad' | 'rocket' | 'wallet';
export type PaymentStatus = 'pending_verification' | 'paid' | 'rejected';
export type FulfillmentStatus =
  | 'awaiting_payment'
  | 'pending_invite'
  | 'active'
  | 'expired'
  | 'replaced'
  | 'cancelled';

export type WarrantyIssueType =
  | 'invite_not_received'
  | 'login_issue'
  | 'plan_ended_early'
  | 'profile_pin_issue'
  | 'key_error'
  | 'other';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl?: string | null;
  role: 'buyer' | 'admin';
  walletBalanceBdt: number;
  locale: Locale;
}

export interface StoreSettings {
  storeName: string;
  tagline?: string;
  logoUrl?: string;
  faviconUrl?: string;
  siteUrl?: string;
  detectedOrigin?: string;
  currencySymbol: string;
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
  supportWhatsapp: string;
  supportEmail: string;
  takapulseConfigured?: boolean;
  googleLoginEnabled?: boolean;
  googleClientId?: string;
  googleSecretConfigured?: boolean;
  googleConfigured?: boolean;
}

export interface PlanItem {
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
  availableStock: number;
  effectiveStock: number;
}

export interface ProductItem {
  id: string;
  slug: string;
  category: ProductCategory;
  name: string;
  tagline: string;
  description: string;
  deliveryType: DeliveryType;
  warrantyLabel: string;
  warrantyDays: number;
  mediaPath: string;
  mediaUrl: string;
  featured: boolean;
  active: boolean;
  sortOrder: number;
  instructionsEn: string;
  instructionsBn: string;
  plans: PlanItem[];
}

export interface BundleItem {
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

export interface CouponItem {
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

export interface AppliedCoupon {
  code: string;
  label: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  discountBdt: number;
  finalAmountBdt: number;
}

export interface StockAlertItem {
  id: string;
  productId: string;
  planId: string | null;
  email: string;
  productName: string;
  planLabel: string;
  status: 'waiting' | 'notified';
  createdAt: string;
}

export interface StockItem {
  id: string;
  planId: string;
  productId: string;
  productName?: string;
  planLabel?: string;
  itemType: 'credential' | 'license_key' | 'invite_slot';
  payloadEmail: string | null;
  payloadSecret: string;
  notes: string | null;
  status: 'available' | 'reserved' | 'sold' | 'defective';
  orderId: string | null;
  soldAt: string | null;
  createdAt: string;
}

export interface OrderItem {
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
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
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

export interface TransactionItem {
  id: string;
  userId: string | null;
  orderId: string | null;
  buyerEmail?: string | null;
  type: 'order_payment' | 'wallet_topup' | 'refund';
  method: PaymentMethod;
  amountBdt: number;
  senderNumber: string | null;
  trxId: string | null;
  status: 'pending' | 'verified' | 'rejected';
  createdAt: string;
  verifiedAt: string | null;
}

export interface WarrantyClaimItem {
  id: string;
  orderId: string;
  orderNumber?: string;
  productName?: string;
  planLabel?: string;
  planId?: string;
  deliveryType?: DeliveryType;
  availableStock?: number;
  userId: string | null;
  buyerEmail: string;
  issueType?: WarrantyIssueType | string;
  reason: string;
  status: 'open' | 'replaced' | 'resolved' | 'declined';
  resolutionNote: string | null;
  replacementStockId: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface AdminOverview {
  totalRevenueBdt: number;
  pendingPaymentsCount: number;
  pendingInvitesCount: number;
  activeOrdersCount: number;
  openWarrantiesCount: number;
  availableStockCount: number;
  waitingStockAlertsCount?: number;
  expiringSoonOrders: OrderItem[];
  lowStockPlans: Array<PlanItem & { productName: string }>;
}

export interface AdminUpdateStatus {
  update_available: boolean;
  current_version: string;
  latest_version: string;
  release_notes: string;
  can_trigger?: boolean;
}

export type AppRoute =
  | { page: 'home' }
  | { page: 'product'; slug: string }
  | { page: 'pay'; planId?: string; bundleId?: string; renewOrderId?: string }
  | { page: 'orders' }
  | { page: 'account' }
  | { page: 'terms' }
  | { page: 'releases'; version?: string }
  | { page: 'admin' };

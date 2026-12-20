import type { DeliveryType, FulfillmentStatus, PaymentMethod, PaymentStatus, ProductCategory } from '../types';

export function formatBdt(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `৳${safe.toLocaleString('en-BD')}`;
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getDaysRemaining(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return null;
  const diff = target - Date.now();
  return Math.ceil(diff / 86_400_000);
}

export function formatExpiryCountdown(iso: string | null | undefined): {
  label: string;
  tone: 'normal' | 'warning' | 'expired';
} {
  const days = getDaysRemaining(iso);
  if (days === null) return { label: 'Pending activation', tone: 'normal' };
  if (days < 0) return { label: `Expired ${Math.abs(days)}d ago`, tone: 'expired' };
  if (days === 0) return { label: 'Expires today', tone: 'warning' };
  if (days <= 7) return { label: `${days}d left`, tone: 'warning' };
  return { label: `${days} days left`, tone: 'normal' };
}

export function maskSecret(secret: string): string {
  const clean = secret.trim();
  if (clean.length <= 4) return '••••';
  return `${clean.slice(0, 2)}${'•'.repeat(Math.min(10, clean.length - 4))}${clean.slice(-2)}`;
}

export function categoryLabel(category: ProductCategory): string {
  switch (category) {
    case 'ai':
      return 'AI Plans';
    case 'ott':
      return 'OTT';
    case 'saas':
      return 'SaaS';
    case 'license':
      return 'Licenses';
  }
}

export function deliveryLabel(type: DeliveryType): string {
  return type === 'instant_stock' ? 'Instant Delivery' : 'Gmail Invite';
}

export function paymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'takapulse':
      return 'TakaPulse';
    case 'bkash':
      return 'bKash';
    case 'nagad':
      return 'Nagad';
    case 'rocket':
      return 'Rocket';
    case 'wallet':
      return 'Wallet';
  }
}

export function paymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'paid':
      return 'Paid';
    case 'pending_verification':
      return 'Verifying TrxID';
    case 'rejected':
      return 'Rejected';
  }
}

export function fulfillmentStatusLabel(status: FulfillmentStatus): string {
  switch (status) {
    case 'awaiting_payment':
      return 'Awaiting verification';
    case 'pending_invite':
      return 'Pending Invite';
    case 'active':
      return 'Active';
    case 'expired':
      return 'Expired';
    case 'replaced':
      return 'Replaced';
    case 'cancelled':
      return 'Cancelled';
  }
}

export function sanitizeImageUrl(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return trimmed;
  return '';
}

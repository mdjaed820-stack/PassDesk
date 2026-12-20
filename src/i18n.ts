import type { Locale, WarrantyIssueType } from './types';

export const WARRANTY_ISSUES: Array<{
  id: WarrantyIssueType;
  en: string;
  bn: string;
}> = [
  { id: 'invite_not_received', en: 'Invite Not Received', bn: 'ইনভাইট ইমেইল আসেনি' },
  { id: 'login_issue', en: 'Login Issue', bn: 'লগইন করতে সমস্যা হচ্ছে' },
  { id: 'plan_ended_early', en: 'Plan Ended Early', bn: 'মেয়াদের আগেই প্ল্যান শেষ' },
  { id: 'profile_pin_issue', en: 'Profile / PIN Issue', bn: 'প্রোফাইল বা PIN সমস্যা' },
  { id: 'key_error', en: 'License Key Error', bn: 'লাইসেন্স কী কাজ করছে না' },
  { id: 'other', en: 'Other Issue', bn: 'অন্যান্য সমস্যা' },
];

export function warrantyIssueLabel(
  type: WarrantyIssueType | string | undefined,
  locale: Locale = 'en'
): string {
  const match = WARRANTY_ISSUES.find((i) => i.id === type);
  if (!match) return locale === 'bn' ? 'অন্যান্য সমস্যা' : 'General Issue';
  return locale === 'bn' ? match.bn : match.en;
}

export const COPY = {
  en: {
    nav: {
      catalog: 'Catalog',
      orders: 'Orders',
      terms: 'Terms',
      admin: 'Admin',
      account: 'Account',
      wallet: 'Wallet',
      store: 'Store',
      pay: 'Pay',
    },
    hero: {
      headline: 'Verified AI, OTT & SaaS plans delivered fast in BDT.',
      subtitle:
        'Pay smoothly via TakaPulse, bKash, Nagad, Rocket, or Wallet balance. Get instant credentials or personal Gmail family invites backed by full replacement warranty.',
      explore: 'Explore Plans',
      warrantyBtn: 'Warranty Policy',
      instant: 'Instant Delivery',
      warranty: 'Full Warranty',
      takapulse: 'TakaPulse Pay',
    },
    bundles: {
      title: 'Combo Bundles',
      subtitle: 'Pair AI + Streaming or Workspace tools for instant savings in BDT.',
      save: 'Save',
      cta: 'Buy Bundle',
    },
    categories: {
      all: 'All Plans',
      ai: 'AI Plans',
      ott: 'OTT',
      saas: 'SaaS',
      license: 'Licenses',
      saved: 'Saved',
    },
    searchPlaceholder: 'Search AI, Netflix, Notion...',
    product: {
      starts: 'Starts',
      buyNow: 'Buy Now',
      notifyRestock: 'Notify When Restocked',
    },
    restock: {
      title: 'Notify when back in stock',
      subtitle: 'Leave your email and we will alert you the moment fresh slots arrive.',
      placeholder: 'you@example.com',
      submit: 'Notify Me',
      success: 'You are on the restock alert list!',
    },
    checkout: {
      title: 'Fast Checkout',
      total: 'Total',
      promoLabel: 'Promo / Coupon code',
      promoPlaceholder: 'Try WELCOME10 or AI50',
      apply: 'Apply',
      remove: 'Remove',
      subtotal: 'Subtotal',
      discount: 'Coupon discount',
      takapulseHeading: 'TakaPulse Automated Checkout',
      takapulseTip:
        'Complete payment through TakaPulse with protected single-use verification and instant order confirmation.',
      securityNotice: 'Protected single-use verification · Enterprise-grade security',
      payWithTakaPulse: 'Pay with TakaPulse',
      payWithWallet: 'Pay from Wallet',
      verifySubmit: 'Verify & Submit',
    },
    orders: {
      title: 'My Orders',
      subtitle: 'Active subscriptions, expiry countdowns, credentials & self-service warranty.',
      claimWarranty: 'Claim Warranty',
      claimOpen: 'Claim Open',
      renewAgain: 'Renew / Order Again',
      pickIssue: 'What went wrong?',
      shortNote: 'Short note (optional details)',
      submitClaim: 'Submit Warranty Claim',
    },
  },
  bn: {
    nav: {
      catalog: 'ক্যাটালগ',
      orders: 'অর্ডার',
      terms: 'শর্তাবলী',
      admin: 'অ্যাডমিন',
      account: 'অ্যাকাউন্ট',
      wallet: 'ওয়ালেট',
      store: 'স্টোর',
      pay: 'পেমেন্ট',
    },
    hero: {
      headline: 'ভেরিফায়েড AI, OTT ও SaaS প্ল্যান — দ্রুত ডেলিভারি টাকায় (৳)।',
      subtitle:
        'TakaPulse, বিকাশ, নগদ, রকেট বা ওয়ালেট ব্যালেন্সে নিরাপদে পেমেন্ট করুন। ইনস্ট্যান্ট লগইন অথবা ব্যক্তিগত জিমেইল ইনভাইট পান পূর্ণ রিপ্লেসমেন্ট ওয়ারেন্টিসহ।',
      explore: 'প্ল্যান দেখুন',
      warrantyBtn: 'ওয়ারেন্টি নীতিমালা',
      instant: 'ইনস্ট্যান্ট ডেলিভারি',
      warranty: 'পূর্ণ ওয়ারেন্টি',
      takapulse: 'TakaPulse পেমেন্ট',
    },
    bundles: {
      title: 'কম্বো বান্ডেল',
      subtitle: 'AI ও স্ট্রিমিং বা ওয়ার্কস্পেস একসাথে নিয়ে সাথে সাথেই সাশ্রয় করুন।',
      save: 'সাশ্রয়',
      cta: 'বান্ডেল কিনুন',
    },
    categories: {
      all: 'সব প্ল্যান',
      ai: 'AI প্ল্যান',
      ott: 'OTT',
      saas: 'SaaS',
      license: 'লাইসেন্স',
      saved: 'সেভড',
    },
    searchPlaceholder: 'AI, Netflix, Notion খুঁজুন...',
    product: {
      starts: 'শুরু',
      buyNow: 'এখনই কিনুন',
      notifyRestock: 'স্টক এলে জানান',
    },
    restock: {
      title: 'স্টক ফিরে এলে ইমেইল পান',
      subtitle: 'আপনার ইমেইল দিন — নতুন স্লট চালু হওয়া মাত্রই জানিয়ে দেব।',
      placeholder: 'you@example.com',
      submit: 'আমাকে জানান',
      success: 'আপনাকে রিস্টক অ্যালার্ট তালিকায় যুক্ত করা হয়েছে!',
    },
    checkout: {
      title: 'দ্রুত চেকআউট',
      total: 'মোট',
      promoLabel: 'প্রোমো / কুপন কোড',
      promoPlaceholder: 'যেমন: WELCOME10 বা AI50',
      apply: 'অ্যাপ্লাই',
      remove: 'বাদ দিন',
      subtotal: 'সাবটোটাল',
      discount: 'কুপন ছাড়',
      takapulseHeading: 'TakaPulse অটোমেটেড চেকআউট',
      takapulseTip:
        'TakaPulse এর মাধ্যমে সুরক্ষিত পেমেন্ট সম্পন্ন করুন এবং সাথে সাথে অর্ডার কনফার্মেশন পান।',
      securityNotice: 'সুরক্ষিত সিঙ্গেল-ইউজ ভেরিফিকেশন · এন্টারপ্রাইজ-গ্রেড নিরাপত্তা',
      payWithTakaPulse: 'TakaPulse এ পেমেন্ট করুন',
      payWithWallet: 'ওয়ালেট থেকে পে করুন',
      verifySubmit: 'যাচাই ও সাবমিট করুন',
    },
    orders: {
      title: 'আমার অর্ডার',
      subtitle: 'সক্রিয় সাবস্ক্রিপশন, মেয়াদ কাউন্টডাউন, লগইন ও সেলফ-সার্ভিস ওয়ারেন্টি।',
      claimWarranty: 'ওয়ারেন্টি ক্লেইম',
      claimOpen: 'ক্লেইম চলমান',
      renewAgain: 'রিনিউ / আবার কিনুন',
      pickIssue: 'কী সমস্যা হচ্ছে?',
      shortNote: 'সংক্ষিপ্ত নোট (ঐচ্ছিক)',
      submitClaim: 'ওয়ারেন্টি ক্লেইম জমা দিন',
    },
  },
} as const;

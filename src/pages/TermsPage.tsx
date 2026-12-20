import { useEffect, useState } from 'react';
import { ScrollReveal } from '../components/ScrollReveal';
import { useStore } from '../context/StoreContext';

const TERMS_EN = [
  {
    title: '01. Delivery Types & Turnaround',
    body: 'Instant Delivery plans provide your credentials or retail license keys right inside My Orders once payment is verified (immediate for TakaPulse & Wallet payments, and typically 5–20 minutes for manual bKash, Nagad, or Rocket verification). Gmail Invite plans send an invitation directly to your personal email within 15–60 minutes.',
  },
  {
    title: '02. Full-Term Replacement Warranty',
    body: 'Every subscription carries the warranty duration printed on its plan page. If an account loses access or a family group interrupts before your expiry date, submit a Warranty Claim from My Orders. Verified claims receive a free replacement or fresh invitation.',
  },
  {
    title: '03. Usage Rules That Keep Warranty Valid',
    body: 'Do not change the password, recovery email, phone number, or billing profile on shared or ready-made accounts. Use streaming profiles only on the agreed single-screen limit. Leaving a family group manually before the end of your term voids free re-invitation.',
  },
  {
    title: '04. Payments, Verification & Refund Policy',
    body: 'Complete payment through TakaPulse checkout or send the exact BDT amount shown on Checkout. Protected single-use verification ensures every payment reference is processed securely once. Full refunds to your bKash, Nagad, Rocket, or PassDesk Wallet are issued if we cannot deliver or replace a plan within 24 hours.',
  },
];

const TERMS_BN = [
  {
    title: '০১. ডেলিভারি পদ্ধতি ও সময়সীমা',
    body: 'ইনস্ট্যান্ট ডেলিভারি (Instant Delivery) প্ল্যানগুলোর লগইন তথ্য বা লাইসেন্স কী পেমেন্ট যাচাইয়ের সাথে সাথেই My Orders পেজে পাওয়া যায় (TakaPulse ও ওয়ালেট পেমেন্টে তাৎক্ষণিক এবং ম্যানুয়াল বিকাশ/নগদ/রকেট যাচাইয়ে সাধারণত ৫–২০ মিনিট)। জিমেইল ইনভাইট প্ল্যানের ক্ষেত্রে আপনার ব্যক্তিগত ইমেইলে ১৫–৬০ মিনিটের মধ্যে ইনভাইট পাঠানো হয়।',
  },
  {
    title: '০২. পূর্ণ-মেয়াদী রিপ্লেসমেন্ট ওয়ারেন্টি',
    body: 'প্রতিটি সাবস্ক্রিপশনের সাথে পণ্যের পেজে উল্লেখিত মেয়াদের ওয়ারেন্টি প্রযোজ্য। মেয়াদ শেষ হওয়ার আগে কোনো অ্যাকাউন্ট বা ফ্যামিলি স্লটে সমস্যা হলে My Orders পেজ থেকে সরাসরি Warranty Claim জমা দিন। যাচাই শেষে বিনামূল্যে রিপ্লেসমেন্ট দেওয়া হবে।',
  },
  {
    title: '০৩. ওয়ারেন্টি বহাল রাখার শর্তাবলী',
    body: 'রেডিমেড অ্যাকাউন্টের পাসওয়ার্ড, রিকভারি ইমেইল, ফোন নম্বর বা বিলিং সেটিংস পরিবর্তন করবেন না। স্ট্রিমিং প্রোফাইল নির্ধারিত ১টি স্ক্রিন সীমার মধ্যে ব্যবহার করুন। মেয়াদ শেষ হওয়ার আগে নিজে থেকে ফ্যামিলি গ্রুপ ত্যাগ করলে ফ্রি রি-ইনভাইট পাওয়া যাবে না।',
  },
  {
    title: '০৪. পেমেন্ট, যাচাইকরণ ও রিফান্ড নীতিমালা',
    body: 'TakaPulse চেকআউট অথবা প্রদর্শিত বর্তমান নম্বরে সঠিক পরিমাণ টাকা (৳) পরিশোধ করুন। সুরক্ষিত সিঙ্গেল-ইউজ ভেরিফিকেশনের মাধ্যমে প্রতিটি পেমেন্ট নিরাপদে যাচাই করা হয়। ২৪ ঘণ্টার মধ্যে ডেলিভারি বা রিপ্লেসমেন্ট দিতে ব্যর্থ হলে আপনার বিকাশ/নগদ/রকেট নম্বর অথবা PassDesk ওয়ালেটে পূর্ণ অর্থ রিফান্ড করা হবে।',
  },
];

export function TermsPage() {
  const { settings, navigate, locale } = useStore();
  const [lang, setLang] = useState<'both' | 'en' | 'bn'>(locale === 'bn' ? 'bn' : 'both');

  useEffect(() => {
    setLang(locale === 'bn' ? 'bn' : 'both');
  }, [locale]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {locale === 'bn' ? 'শর্তাবলী ও ওয়ারেন্টি নীতিমালা' : 'Terms & Warranty Policy'}
          </h1>
          <p className="text-sm text-zinc-400 font-bn">
            {settings.storeName} — সেবা শর্তাবলী, ডেলিভারি ও ওয়ারেন্টি নীতিমালা
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white/[0.04] border border-white/10 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setLang('both')}
            className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
              lang === 'both' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Both
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg cursor-pointer transition-all ${
              lang === 'en' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLang('bn')}
            className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg font-bn cursor-pointer transition-all ${
              lang === 'bn' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            বাংলা
          </button>
        </div>
      </div>

      <div
        className={`grid grid-cols-1 gap-6 ${
          lang === 'both' ? 'lg:grid-cols-2' : 'max-w-3xl'
        }`}
      >
        {lang !== 'bn' ? (
          <ScrollReveal as="section" className="pd-card p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-base font-bold text-white border-b border-white/[0.08] pb-2">
              English Terms
            </h2>
            <div className="space-y-4">
              {TERMS_EN.map((item) => (
                <div key={item.title} className="space-y-1">
                  <h3 className="text-sm font-semibold text-zinc-100">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-zinc-400">{item.body}</p>
                </div>
              ))}
            </div>
          </ScrollReveal>
        ) : null}

        {lang !== 'en' ? (
          <ScrollReveal as="section" delayMs={60} className="pd-card p-5 sm:p-6 space-y-5 font-bn">
            <h2 className="text-base font-bold text-white border-b border-white/[0.08] pb-2">
              বাংলা নীতিমালা
            </h2>
            <div className="space-y-4">
              {TERMS_BN.map((item) => (
                <div key={item.title} className="space-y-1">
                  <h3 className="text-sm font-semibold text-zinc-100">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-zinc-400">{item.body}</p>
                </div>
              ))}
            </div>
          </ScrollReveal>
        ) : null}
      </div>

      <ScrollReveal className="pd-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-zinc-400">
        <div>
          <span className="font-semibold text-zinc-100">Support: </span>
          <span>{settings.supportEmail}</span>
          <span aria-hidden="true"> · </span>
          <span className="tabular-nums">{settings.supportWhatsapp}</span>
        </div>
        <button
          type="button"
          onClick={() => navigate({ page: 'orders' })}
          className="font-semibold text-indigo-400 hover:text-indigo-300 hover:underline cursor-pointer self-start sm:self-auto"
        >
          {locale === 'bn'
            ? 'ওয়ারেন্টি সাপোর্টের জন্য My Orders খুলুন'
            : 'Open My Orders to request warranty support'}
        </button>
      </ScrollReveal>
    </div>
  );
}

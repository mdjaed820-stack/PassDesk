-- PassDesk Initial Seed Data for Cloudflare D1
-- Apply after 0001_init.sql

INSERT OR IGNORE INTO settings (key, value) VALUES
  ('store_name', 'PassDesk'),
  ('currency', 'BDT'),
  ('currency_symbol', '৳'),
  ('bkash_number', '01711-000111'),
  ('nagad_number', '01812-000222'),
  ('rocket_number', '01913-0003338'),
  ('support_whatsapp', '+8801711000111'),
  ('support_email', 'support@passdesk.store'),
  ('admin_passcode_hash', '');

INSERT OR IGNORE INTO products
  (id, slug, category, name, tagline, description, delivery_type, warranty_label, warranty_days, media_path, featured, active, sort_order, instructions_en, instructions_bn)
VALUES
  (
    'prod_google_ai_family',
    'google-ai-pro-family-slot',
    'ai',
    'Google AI Pro — Family Slot',
    '2 TB cloud storage & Gemini Pro on your own Gmail.',
    'Join a verified Google One family group using your personal Gmail. Keep your files, chats, and history completely private while unlocking Gemini Pro and workspace AI tools.',
    'invite_slot',
    'Full-term warranty',
    30,
    'card_google_ai_1797687076899.jpg',
    1,
    1,
    1,
    'Submit the Gmail address you want invited. Accept the Google Family invitation email within 24 hours. Do not leave the family group mid-cycle.',
    'যে জিমেইল অ্যাকাউন্টে অ্যাক্সেস চান সেটি চেকআউটে লিখুন। ২৪ ঘণ্টার মধ্যে গুগল ফ্যামিলি ইনভাইট ইমেইলটি অ্যাক্সেপ্ট করুন। মেয়াদ শেষ হওয়ার আগে ফ্যামিলি গ্রুপ ত্যাগ করবেন না।'
  ),
  (
    'prod_google_ai_3m',
    'google-ai-pro-3m-personal',
    'ai',
    'Google AI Pro — 3-Month Personal Email',
    'Private 90-day activation tied to your personal email.',
    'Enjoy uninterrupted Google AI Pro access with 2 TB storage, NotebookLM Plus, and deep research capabilities activated directly for your personal email address.',
    'invite_slot',
    '90-day replacement',
    90,
    'card_google_ai_1797687076899.jpg',
    1,
    1,
    2,
    'Provide your personal Gmail address. Activation completes within 15–45 minutes after TrxID verification.',
    'আপনার ব্যক্তিগত জিমেইল ঠিকানা দিন। TrxID যাচাইয়ের ১৫–৪৫ মিনিটের মধ্যে অ্যাক্টিভেশন সম্পন্ন হবে।'
  ),
  (
    'prod_gemini_plus',
    'gemini-plus-plan',
    'ai',
    'Gemini Plus — 1M / 12M',
    'Dedicated credentials delivered immediately after payment.',
    'Fast access to Gemini Plus with ready-to-use login credentials delivered automatically upon TakaPulse, bKash, Nagad, Rocket, or wallet confirmation.',
    'instant_stock',
    '30-day replacement',
    30,
    'card_google_ai_1797687076899.jpg',
    1,
    1,
    3,
    'Copy your delivered login details from Orders. Avoid changing recovery email or billing profile to keep full warranty coverage.',
    'অর্ডার পেজ থেকে লগইন তথ্য কপি করুন। ওয়ারেন্টি বজায় রাখতে রিকভারি ইমেইল বা বিলিং সেটিংস পরিবর্তন করবেন না।'
  ),
  (
    'prod_netflix_uhd',
    'netflix-4k-uhd-slot',
    'ott',
    'Netflix 4K UHD — Private Profile',
    'PIN-locked Ultra HD screen with instant vault delivery.',
    'Dedicated single-screen profile inside a billed 4K Ultra HD household plan. Works smoothly on Smart TV, mobile, and desktop browsers with zero buffering.',
    'instant_stock',
    'Full-term warranty',
    30,
    'card_streaming_ott_1797687081323.jpg',
    1,
    1,
    4,
    'Sign in only on 1 device at a time using your assigned profile name and PIN. Do not rename other profiles.',
    'নির্ধারিত প্রোফাইল ও PIN ব্যবহার করে একবারে কেবল ১টি ডিভাইসে ব্যবহার করুন। অন্য কারো প্রোফাইল পরিবর্তন করবেন না।'
  ),
  (
    'prod_notion_plus',
    'notion-plus-workspace',
    'saas',
    'Notion Plus — Team Invite',
    'Unlimited blocks, 30-day history, and custom sites.',
    'Upgrade your personal Notion workspace email via verified team invite with full privacy controls and automatic renewal reminders before expiry.',
    'invite_slot',
    'Full-term warranty',
    90,
    'card_saas_productivity_1797687082088.jpg',
    0,
    1,
    5,
    'Enter your Notion account email during checkout. Accept the workspace invite link sent to your inbox.',
    'চেকআউটে আপনার নোটেশন ইমেইল লিখুন। ইনবক্সে যাওয়া ওয়ার্কস্পেস ইনভাইট লিংকটি অ্যাক্সেপ্ট করুন।'
  ),
  (
    'prod_win11_pro_key',
    'windows-11-pro-retail-key',
    'license',
    'Windows 11 Pro — Retail Key',
    'Genuine 25-character key with instant vault delivery.',
    'One-time activation retail license key for Windows 11 Pro (64-bit). Instant digital delivery immediately after TrxID verification or wallet payment.',
    'instant_stock',
    'Lifetime activation',
    365,
    'card_cloud_license_1797687097455.jpg',
    0,
    1,
    6,
    'Open Settings → System → Activation → Change product key, then paste the 25-character license key.',
    'Settings → System → Activation → Change product key এ গিয়ে ২৫-অক্ষরের কী পেস্ট করুন।'
  );

INSERT OR IGNORE INTO plans
  (id, product_id, label, duration_months, duration_label, price_bdt, compare_price_bdt, warranty_days, delivery_type, manual_slot_quota, active, sort_order)
VALUES
  ('plan_gai_fam_1m', 'prod_google_ai_family', '1 Month Slot', 1, '1 Month', 390, 650, 30, 'invite_slot', 18, 1, 1),
  ('plan_gai_fam_3m', 'prod_google_ai_family', '3 Months Slot', 3, '3 Months', 1050, 1950, 90, 'invite_slot', 12, 1, 2),
  ('plan_gai_fam_12m', 'prod_google_ai_family', '12 Months Slot', 12, '12 Months', 3600, 6900, 365, 'invite_slot', 6, 1, 3),
  ('plan_gai_3m_pers', 'prod_google_ai_3m', '3 Months Personal', 3, '3 Months', 1150, 2100, 90, 'invite_slot', 14, 1, 1),
  ('plan_gemini_1m', 'prod_gemini_plus', '1 Month Ready Account', 1, '1 Month', 450, 750, 30, 'instant_stock', 0, 1, 1),
  ('plan_gemini_12m', 'prod_gemini_plus', '12 Months Ready Account', 12, '12 Months', 3990, 7800, 365, 'instant_stock', 0, 1, 2),
  ('plan_netflix_1m', 'prod_netflix_uhd', '1 Month UHD Profile', 1, '1 Month', 320, 450, 30, 'instant_stock', 0, 1, 1),
  ('plan_netflix_3m', 'prod_netflix_uhd', '3 Months UHD Profile', 3, '3 Months', 890, 1350, 90, 'instant_stock', 0, 1, 2),
  ('plan_notion_3m', 'prod_notion_plus', '3 Months Invite', 3, '3 Months', 590, 1100, 90, 'invite_slot', 10, 1, 1),
  ('plan_notion_12m', 'prod_notion_plus', '12 Months Invite', 12, '12 Months', 1890, 3600, 365, 'invite_slot', 5, 1, 2),
  ('plan_win11_key', 'prod_win11_pro_key', '1 PC Retail License', 12, '12 Months', 790, 1650, 365, 'instant_stock', 0, 1, 1);

INSERT OR IGNORE INTO stock_items
  (id, plan_id, product_id, item_type, payload_email, payload_secret, notes, status)
VALUES
  ('stk_gem_1', 'plan_gemini_1m', 'prod_gemini_plus', 'credential', 'gem.slot01@vault.local', 'DemoPass#G01!', 'Profile 1 · Do not change recovery email', 'available'),
  ('stk_gem_2', 'plan_gemini_1m', 'prod_gemini_plus', 'credential', 'gem.slot02@vault.local', 'DemoPass#G02!', 'Profile 2 · Verified active', 'available'),
  ('stk_gem_12_1', 'plan_gemini_12m', 'prod_gemini_plus', 'credential', 'gem.yr01@vault.local', 'DemoPass#Y01!', 'Annual seat · Full replacement warranty', 'available'),
  ('stk_nflx_1', 'plan_netflix_1m', 'prod_netflix_uhd', 'credential', 'uhd.pool01@vault.local', 'Stream#4410 | PIN: 4821', 'Screen 3 · 4K UHD', 'available'),
  ('stk_nflx_2', 'plan_netflix_1m', 'prod_netflix_uhd', 'credential', 'uhd.pool02@vault.local', 'Stream#8821 | PIN: 7190', 'Screen 2 · 4K UHD', 'available'),
  ('stk_nflx_3m_1', 'plan_netflix_3m', 'prod_netflix_uhd', 'credential', 'uhd.qtr01@vault.local', 'Stream#9124 | PIN: 3042', 'Screen 1 · 90-day lock', 'available'),
  ('stk_win_1', 'plan_win11_key', 'prod_win11_pro_key', 'license_key', NULL, 'W11PR-X8K2M-9Q4TN-7V2PL-DEMO1', 'Retail online activation key', 'available'),
  ('stk_win_2', 'plan_win11_key', 'prod_win11_pro_key', 'license_key', NULL, 'W11PR-M3R7B-6L8WC-4J9DX-DEMO2', 'Retail online activation key', 'available');

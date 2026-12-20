import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Palette,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../api';
import { useStore } from '../../context/StoreContext';
import type { StoreSettings } from '../../types';
import { CopyButton } from '../MotionPrimitives';

interface AdminWhiteLabelSettingsProps {
  settingsForm: StoreSettings;
  onSettingsUpdated: (next: StoreSettings) => void;
}

const MAX_LOGO_BYTES = 512 * 1024;
const MAX_FAVICON_BYTES = 128 * 1024;

export function AdminWhiteLabelSettings({
  settingsForm,
  onSettingsUpdated,
}: AdminWhiteLabelSettingsProps) {
  const { adminToken, showNotice } = useStore();

  // Site Branding state
  const [storeName, setStoreName] = useState(settingsForm.storeName || '');
  const [tagline, setTagline] = useState(settingsForm.tagline || '');
  const [logoUrl, setLogoUrl] = useState(settingsForm.logoUrl || '');
  const [faviconUrl, setFaviconUrl] = useState(settingsForm.faviconUrl || '');
  const [siteUrl, setSiteUrl] = useState(settingsForm.siteUrl || '');
  const [brandingBusy, setBrandingBusy] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'logo' | 'favicon' | null>(null);
  const [brandingError, setBrandingError] = useState<string | null>(null);

  // Google Login state
  const [googleEnabled, setGoogleEnabled] = useState(Boolean(settingsForm.googleLoginEnabled));
  const [googleClientId, setGoogleClientId] = useState(settingsForm.googleClientId || '');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const [clearSecret, setClearSecret] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  // Domain / Webhook state
  const [domainBusy, setDomainBusy] = useState(false);
  const [domainError, setDomainError] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const faviconInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setStoreName(settingsForm.storeName || '');
    setTagline(settingsForm.tagline || '');
    setLogoUrl(settingsForm.logoUrl || '');
    setFaviconUrl(settingsForm.faviconUrl || '');
    setSiteUrl(settingsForm.siteUrl || '');
    setGoogleEnabled(Boolean(settingsForm.googleLoginEnabled));
    setGoogleClientId(settingsForm.googleClientId || '');
  }, [settingsForm]);

  const detectedBrowserOrigin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const liveOrigin = (
    siteUrl.trim() ||
    settingsForm.siteUrl ||
    settingsForm.detectedOrigin ||
    detectedBrowserOrigin
  ).replace(/\/+$/, '');

  const webhookUrl = `${liveOrigin}/api/payments/takapulse/webhook`;
  const oauthRedirectUri = `${liveOrigin}/api/auth/google/callback`;
  const catalogCurl = `curl -s "${liveOrigin}/api/catalog"`;
  const lookupCurl = `curl -s "${liveOrigin}/api/orders/lookup?orderNumber=PD-481920&email=buyer@example.com"`;

  const handleAssetUpload = (target: 'logo' | 'favicon', file: File | undefined) => {
    if (!file || !adminToken) return;
    setBrandingError(null);

    const maxBytes = target === 'favicon' ? MAX_FAVICON_BYTES : MAX_LOGO_BYTES;
    if (file.size > maxBytes) {
      setBrandingError(
        target === 'favicon'
          ? 'Favicon must be under 128 KB (PNG, ICO, or SVG).'
          : 'Logo must be under 512 KB (PNG, JPG, SVG, or WebP).'
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setBrandingError('Could not read the selected image file.');
        return;
      }
      setUploadingTarget(target);
      try {
        const res = await apiFetch<{ target: 'logo' | 'favicon'; url: string }>(
          '/api/admin/branding/upload',
          {
            method: 'POST',
            token: adminToken,
            body: JSON.stringify({ target, dataUrl }),
          }
        );
        if (target === 'logo') {
          setLogoUrl(res.url);
          onSettingsUpdated({ ...settingsForm, logoUrl: res.url });
          showNotice('Site logo updated', 'success');
        } else {
          setFaviconUrl(res.url);
          onSettingsUpdated({ ...settingsForm, faviconUrl: res.url });
          showNotice('Favicon updated', 'success');
        }
      } catch (err) {
        setBrandingError(err instanceof Error ? err.message : 'Unable to upload image.');
      } finally {
        setUploadingTarget(null);
      }
    };
    reader.onerror = () => setBrandingError('Could not read the selected file.');
    reader.readAsDataURL(file);
  };

  const handleRemoveAsset = async (target: 'logo' | 'favicon') => {
    if (!adminToken) return;
    setBrandingError(null);
    setUploadingTarget(target);
    try {
      const payload = target === 'logo' ? { logoUrl: '' } : { faviconUrl: '' };
      const res = await apiFetch<{ settings: StoreSettings }>('/api/admin/settings', {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify(payload),
      });
      if (target === 'logo') setLogoUrl('');
      else setFaviconUrl('');
      onSettingsUpdated(res.settings);
      showNotice(target === 'logo' ? 'Site logo removed' : 'Favicon removed', 'success');
    } catch (err) {
      setBrandingError(err instanceof Error ? err.message : 'Unable to remove asset.');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setBrandingError(null);
    setBrandingBusy(true);
    try {
      const res = await apiFetch<{ settings: StoreSettings }>('/api/admin/settings', {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({
          storeName: storeName.trim(),
          tagline: tagline.trim(),
        }),
      });
      onSettingsUpdated(res.settings);
      showNotice('Site branding saved', 'success');
    } catch (err) {
      setBrandingError(err instanceof Error ? err.message : 'Unable to save branding.');
    } finally {
      setBrandingBusy(false);
    }
  };

  const handleSaveDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setDomainError(null);
    setDomainBusy(true);
    try {
      const res = await apiFetch<{ settings: StoreSettings }>('/api/admin/settings', {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({ siteUrl: siteUrl.trim() }),
      });
      onSettingsUpdated(res.settings);
      showNotice('Site domain override updated', 'success');
    } catch (err) {
      setDomainError(err instanceof Error ? err.message : 'Unable to update site URL.');
    } finally {
      setDomainBusy(false);
    }
  };

  const handleSaveGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setGoogleError(null);
    setGoogleBusy(true);
    try {
      const payload: Record<string, unknown> = {
        googleLoginEnabled: googleEnabled,
        googleClientId: googleClientId.trim(),
      };
      if (clearSecret) {
        payload.clearGoogleSecret = true;
      } else if (googleClientSecret.trim()) {
        payload.googleClientSecret = googleClientSecret.trim();
      }
      const res = await apiFetch<{ settings: StoreSettings }>('/api/admin/settings', {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify(payload),
      });
      setGoogleClientSecret('');
      setClearSecret(false);
      onSettingsUpdated(res.settings);
      showNotice('Google Login settings saved', 'success');
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Unable to save Google settings.');
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Site Branding: Name, Tagline, Logo & Favicon */}
      <section className="pd-card p-5 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">Site Branding</h2>
              <p className="text-xs text-slate-500">
                Appears automatically in the header, sidebars, checkout card, footer, and browser tab.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveBranding} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="brand-name" className="block text-xs font-medium text-slate-600">
                Site name
              </label>
              <input
                id="brand-name"
                type="text"
                required
                maxLength={60}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="PassDesk"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="brand-tagline" className="block text-xs font-medium text-slate-600">
                Tagline
              </label>
              <input
                id="brand-tagline"
                type="text"
                maxLength={140}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Digital Subscriptions Store"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Logo Uploader */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">Site Logo</span>
                <span className="text-[11px] text-slate-500">PNG, JPG, SVG, WebP · max 512 KB</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-14 w-28 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden px-2 shrink-0">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt="Site logo preview"
                      className="max-h-10 max-w-full object-contain"
                    />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-slate-300" aria-hidden="true" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleAssetUpload('logo', file);
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingTarget === 'logo'}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploadingTarget === 'logo' ? 'Uploading...' : logoUrl ? 'Replace' : 'Upload Logo'}
                  </button>
                  {logoUrl ? (
                    <button
                      type="button"
                      disabled={uploadingTarget === 'logo'}
                      onClick={() => void handleRemoveAsset('logo')}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Favicon Uploader */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">Favicon</span>
                <span className="text-[11px] text-slate-500">PNG, ICO, SVG · max 128 KB</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-14 w-14 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center overflow-hidden shrink-0">
                  {faviconUrl ? (
                    <img
                      src={faviconUrl}
                      alt="Favicon preview"
                      className="h-8 w-8 object-contain"
                    />
                  ) : (
                    <Globe className="h-5 w-5 text-slate-300" aria-hidden="true" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={faviconInputRef}
                    type="file"
                    accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleAssetUpload('favicon', file);
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingTarget === 'favicon'}
                    onClick={() => faviconInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploadingTarget === 'favicon'
                      ? 'Uploading...'
                      : faviconUrl
                      ? 'Replace'
                      : 'Upload Favicon'}
                  </button>
                  {faviconUrl ? (
                    <button
                      type="button"
                      disabled={uploadingTarget === 'favicon'}
                      onClick={() => void handleRemoveAsset('favicon')}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {brandingError ? (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {brandingError}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={brandingBusy}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition-all"
          >
            {brandingBusy ? 'Saving...' : 'Save branding'}
          </button>
        </form>
      </section>

      {/* 2. Google Login (OAuth 2.0) */}
      <section className="pd-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">Google Login</h2>
              <p className="text-xs text-slate-500">
                Let buyers sign in with one tap using their Google account. Credentials are encrypted at rest.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap self-start sm:self-center ${
              settingsForm.googleConfigured && googleEnabled
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : settingsForm.googleConfigured
                ? 'bg-slate-100 text-slate-600'
                : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
            }`}
          >
            {settingsForm.googleConfigured && googleEnabled
              ? 'Active'
              : settingsForm.googleConfigured
              ? 'Disabled'
              : 'Setup needed'}
          </span>
        </div>

        <form onSubmit={handleSaveGoogle} className="space-y-4">
          <label className="inline-flex items-center gap-3 cursor-pointer select-none">
            <button
              type="button"
              role="switch"
              aria-checked={googleEnabled}
              onClick={() => setGoogleEnabled((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                googleEnabled ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  googleEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
            <span className="text-xs font-semibold text-slate-800">
              {googleEnabled ? 'Enabled on Login & Sign-Up page' : 'Hidden from buyers'}
            </span>
          </label>

          {/* Copyable Authorized Redirect URI */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
            <span className="block text-[11px] font-semibold text-slate-600">
              Authorized Redirect URI (add in Google Cloud Console)
            </span>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono text-xs text-slate-900 break-all">{oauthRedirectUri}</code>
              <CopyButton text={oauthRedirectUri} label="Redirect URI" compact />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="google-client-id" className="block text-xs font-medium text-slate-600">
                Google Client ID
              </label>
              <input
                id="google-client-id"
                type="text"
                value={googleClientId}
                onChange={(e) => setGoogleClientId(e.target.value)}
                placeholder="xxxxxxxx.apps.googleusercontent.com"
                autoComplete="off"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="google-client-secret"
                  className="block text-xs font-medium text-slate-600"
                >
                  Google Client Secret
                </label>
                {settingsForm.googleSecretConfigured && !clearSecret ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Encrypted secret saved
                  </span>
                ) : null}
              </div>
              <input
                id="google-client-secret"
                type="password"
                value={googleClientSecret}
                onChange={(e) => {
                  setGoogleClientSecret(e.target.value);
                  setClearSecret(false);
                }}
                placeholder={
                  settingsForm.googleSecretConfigured && !clearSecret
                    ? 'Leave blank to keep existing secret'
                    : 'GOCSPX-...'
                }
                autoComplete="new-password"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {settingsForm.googleSecretConfigured && !clearSecret ? (
                <button
                  type="button"
                  onClick={() => setClearSecret(true)}
                  className="text-[11px] font-medium text-rose-700 hover:underline cursor-pointer"
                >
                  Remove saved secret
                </button>
              ) : clearSecret ? (
                <p className="text-[11px] text-amber-700">
                  Saved secret will be cleared when you save.
                </p>
              ) : null}
            </div>
          </div>

          {googleError ? (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {googleError}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={googleBusy}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition-all"
          >
            {googleBusy ? 'Saving...' : 'Save Google Login settings'}
          </button>
        </form>
      </section>

      {/* 3. Auto-Detected Domain, Webhooks & Copyable API Snippets */}
      <section className="pd-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Live Domain, Webhooks &amp; API Docs
              </h2>
              <p className="text-xs text-slate-500">
                Automatically detects your active domain. Override only if you use a custom canonical URL.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap self-start sm:self-center">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Auto-detected
          </span>
        </div>

        <form onSubmit={handleSaveDomain} className="flex flex-col sm:flex-row gap-2.5 items-end">
          <div className="flex-1 w-full space-y-1">
            <label htmlFor="site-url-override" className="block text-xs font-medium text-slate-600">
              Custom site URL override (optional)
            </label>
            <input
              id="site-url-override"
              type="url"
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder={settingsForm.detectedOrigin || detectedBrowserOrigin}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={domainBusy}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {domainBusy ? 'Saving...' : 'Save URL'}
          </button>
        </form>
        {domainError ? <p className="text-xs font-medium text-rose-700">{domainError}</p> : null}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
            <span className="block text-[11px] font-semibold text-slate-600">
              Payment Webhook / Callback URL
            </span>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono text-[11px] text-slate-900 break-all">{webhookUrl}</code>
              <CopyButton text={webhookUrl} label="Webhook URL" compact />
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5">
            <span className="block text-[11px] font-semibold text-slate-600">
              Google OAuth Callback URL
            </span>
            <div className="flex items-center justify-between gap-2">
              <code className="font-mono text-[11px] text-slate-900 break-all">
                {oauthRedirectUri}
              </code>
              <CopyButton text={oauthRedirectUri} label="OAuth callback" compact />
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <h3 className="text-xs font-semibold text-slate-700">Copyable cURL Examples</h3>
          <div className="rounded-xl bg-slate-900 text-slate-100 p-3 flex items-center justify-between gap-3">
            <code className="font-mono text-[11px] overflow-x-auto whitespace-nowrap">
              {catalogCurl}
            </code>
            <CopyButton
              text={catalogCurl}
              label="Catalog cURL"
              compact
              className="border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700"
            />
          </div>
          <div className="rounded-xl bg-slate-900 text-slate-100 p-3 flex items-center justify-between gap-3">
            <code className="font-mono text-[11px] overflow-x-auto whitespace-nowrap">
              {lookupCurl}
            </code>
            <CopyButton
              text={lookupCurl}
              label="Order lookup cURL"
              compact
              className="border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700"
            />
          </div>
        </div>
      </section>
    </div>
  );
}

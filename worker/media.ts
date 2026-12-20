/**
 * Centralized R2-ready media URL resolver.
 * Never hardcodes an R2 bucket binding or creation call; reads optional R2_MEDIA_PREFIX.
 */
export function resolveMediaUrl(mediaPath: string, r2MediaPrefix?: string): string {
  const trimmed = (mediaPath || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const cleanPath = trimmed.replace(/^\/+/, '');
  const prefix = (r2MediaPrefix || '').trim().replace(/\/+$/, '');
  if (prefix) {
    return `${prefix}/${cleanPath}`;
  }
  return `/src/assets/images/${cleanPath}`;
}

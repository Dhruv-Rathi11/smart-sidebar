const SAFE_DATA_IMAGE_REGEX =
  /^data:image\/(?:png|jpe?g|webp|gif|avif|bmp|x-icon);base64,[A-Za-z0-9+/]+=*$/i;

function stripControlChars(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 32 && code !== 127) {
      out += str[i];
    }
  }
  return out;
}

function hasControlChars(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 32 || code === 127) {
      return true;
    }
  }
  return false;
}

/**
 * Sanitizes text extracted from a host webpage (e.g. track title or artist).
 * Strips control characters and bounds length. Always render with textContent / JSX text.
 */
export function sanitizeMediaText(value: unknown, maxLength = 200): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = stripControlChars(value).trim();
  if (!cleaned) return null;
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

/**
 * Validates and sanitizes an artwork URL coming from a webpage.
 * Allows only HTTPS URLs and safe raster `data:image/*;base64,...` URIs (no SVG, javascript:, http:, etc.).
 */
export function sanitizeArtworkUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (hasControlChars(trimmed)) return null;

  if (trimmed.toLowerCase().startsWith('data:')) {
    return SAFE_DATA_IMAGE_REGEX.test(trimmed) ? trimmed : null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

const rawApiBaseUrl = import.meta.env?.VITE_API_BASE_URL;

export function normalizeApiBaseUrl(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return '';
  }

  let url;
  try {
    url = new URL(String(value).trim());
  } catch {
    throw new Error('VITE_API_BASE_URL must be an absolute HTTP or HTTPS origin.');
  }

  if (
    !['http:', 'https:'].includes(url.protocol)
    || url.username
    || url.password
    || url.pathname !== '/'
    || url.search
    || url.hash
  ) {
    throw new Error('VITE_API_BASE_URL must be an absolute HTTP or HTTPS origin.');
  }

  return url.origin;
}

export const API_BASE_URL = normalizeApiBaseUrl(rawApiBaseUrl);

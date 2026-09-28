/**
 * API utility helper for Skardu Dry Fruits.
 * Handles both local development (via Vite proxy) and production (direct URL via VITE_API_URL).
 */
export const getApiUrl = (endpoint: string): string => {
  const envUrl = (import.meta.env.VITE_API_URL || '').trim();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  if (!envUrl) {
    // Development mode: return relative path so Vite proxy forwards to backend
    return cleanEndpoint;
  }

  const base = envUrl.replace(/\/+$/, '');
  // If base already contains /api and cleanEndpoint starts with /api, avoid double /api/api
  if (base.endsWith('/api') && cleanEndpoint.startsWith('/api')) {
    return `${base}${cleanEndpoint.substring(4)}`;
  }
  // If base does not have /api and cleanEndpoint does not have /api
  if (!base.endsWith('/api') && !cleanEndpoint.startsWith('/api')) {
    return `${base}/api${cleanEndpoint}`;
  }
  return `${base}${cleanEndpoint}`;
};

export default getApiUrl;

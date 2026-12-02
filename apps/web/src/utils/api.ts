const rawServerUrl = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim() ?? '';
const SERVER_BASE = rawServerUrl.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  return `${SERVER_BASE}${path}`;
}

export function wsUrl(): string {
  if (SERVER_BASE) {
    const wsBase = SERVER_BASE.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/ws`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

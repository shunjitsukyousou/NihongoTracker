import { Capacitor } from '@capacitor/core';

export const isNativeApp = () => Capacitor.isNativePlatform();

export function isMobileApp() {
  if (isNativeApp()) return true;
  if (!import.meta.env.DEV || typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).get('mobilePreview') === '1')
      sessionStorage.setItem('nihongo:mobile-preview', 'true');
    return sessionStorage.getItem('nihongo:mobile-preview') === 'true';
  } catch {
    return false;
  }
}

const COMPUTER_KEY = 'nihongo.computer';
const DEFAULT_PORT = '3001';

/**
 * Reads the address that the user types, such as `192.168.0.12`.
 * The address without a port gets the phone port of the server.
 */
export function parseComputerAddress(text: string) {
  const trimmed = text.trim();
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`);
    // URL removes port 80 of http, so look for a port in the text.
    if (!url.port && url.protocol === 'http:' && !/:\d+\/*$/.test(trimmed))
      url.port = DEFAULT_PORT;
    return url.hostname ? url.origin : null;
  } catch {
    return null;
  }
}

/** The address of the server that the Android app uses. */
export function computerAddress() {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  return (
    localStorage.getItem(COMPUTER_KEY) ||
    (configured ? new URL(configured).origin : '')
  );
}

export function saveComputerAddress(origin: string) {
  localStorage.setItem(COMPUTER_KEY, origin);
}

/** Without an address, requests fail and the app shows the connection screen. */
export const apiBaseUrl = () =>
  isNativeApp() ? `${computerAddress() || 'http://localhost:3000'}/api/` : '/api/';

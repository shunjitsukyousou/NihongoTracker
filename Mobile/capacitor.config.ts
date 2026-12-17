import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.nihongotracker.mobile',
  appName: 'NihongoTracker',
  webDir: 'www',
  server: {
    androidScheme: 'https',
    // The server on the computer of the user has no HTTPS certificate.
    cleartext: true,
  },
  android: {
    // The page has the address https://localhost, and its images and WebSockets use HTTP.
    allowMixedContent: true,
  },
  plugins: {
    CapacitorHttp: { enabled: true },
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover' },
    Keyboard: { resizeOnFullScreen: true },
  },
};

export default config;

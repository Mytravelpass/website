// Where the app finds the server.
// - Website: leave empty (same server).
// - iOS / Android builds: set to your live server, e.g. 'https://api.travelpass.pk'
const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
export const API_BASE = isNative ? 'https://YOUR-SERVER-DOMAIN' : '';
export const IS_NATIVE = isNative;

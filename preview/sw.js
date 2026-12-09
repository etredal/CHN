/* Preview build: no offline caching here, so it never touches the caches of
   the main app's service worker one folder up. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

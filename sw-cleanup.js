/* Repotools — pembersih service worker/cache versi lama.
   Fitur install aplikasi & offline sudah dihapus. Skrip ini memastikan
   service worker lama tidak terus menyajikan aset basi. */
(() => {
  'use strict';

  if (!('serviceWorker' in navigator)) return;

  const GUARD = 'repotools.sw-cleanup.v1';

  // Bersihkan penanda reload agar URL kembali normal setelah cleanup.
  try {
    const current = new URL(window.location.href);
    if (current.searchParams.has('sw-clean')) {
      current.searchParams.delete('sw-clean');
      window.history.replaceState(null, '', current.pathname + current.search + current.hash);
    }
  } catch { /* URL tidak bisa diubah */ }

  function clearRepotoolsCaches() {
    if (!window.caches || typeof caches.keys !== 'function') return Promise.resolve();
    return caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('repotools-')).map((key) => caches.delete(key))
      ))
      .catch(() => {});
  }

  navigator.serviceWorker.getRegistrations()
    .then(async (registrations) => {
      const hadRegistrations = registrations.length > 0;
      await Promise.all(registrations.map((registration) => registration.unregister().catch(() => false)));
      await clearRepotoolsCaches();

      if (!hadRegistrations) return;
      let alreadyReloaded = false;
      try {
        alreadyReloaded = sessionStorage.getItem(GUARD) === '1';
        if (!alreadyReloaded) sessionStorage.setItem(GUARD, '1');
      } catch { /* sessionStorage diblokir */ }
      if (alreadyReloaded) return;

      const url = new URL(window.location.href);
      url.searchParams.set('sw-clean', String(Date.now()));
      window.location.replace(url.href);
    })
    .catch(() => {});
})();

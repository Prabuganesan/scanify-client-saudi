import { lazy } from 'react';

/**
 * Enhanced lazy loader that automatically retries when dynamic imports fail due to
 * temporary network drops, packet loss, or server chunk updates.
 *
 * @param {Function} componentImport - Dynamic import function, e.g. () => import('./MyPage')
 * @param {number} maxRetries - Maximum number of retries before failing
 * @param {number} delayMs - Delay between retries in milliseconds
 */
export function lazyWithRetry(componentImport, maxRetries = 2, delayMs = 1000) {
  return lazy(() =>
    new Promise((resolve, reject) => {
      const attempt = (retriesLeft) => {
        componentImport()
          .then(resolve)
          .catch((error) => {
            const msg = (error?.message || error?.toString() || '').toLowerCase();
            const isChunkOrNetworkError =
              msg.includes('dynamically imported module') ||
              msg.includes('loading chunk') ||
              msg.includes('chunkloaderror') ||
              msg.includes('network') ||
              msg.includes('failed to fetch') ||
              !navigator.onLine;

            if (retriesLeft > 0 && isChunkOrNetworkError) {
              setTimeout(() => {
                attempt(retriesLeft - 1);
              }, delayMs);
            } else {
              // Check if a build deployment replaced asset hashes and we should do one reload
              const reloadKey = `chunk_reload_${window.location.hash || window.location.pathname}`;
              const hasAutoReloaded = sessionStorage.getItem(reloadKey);

              if (isChunkOrNetworkError && !hasAutoReloaded && navigator.onLine) {
                sessionStorage.setItem(reloadKey, 'true');
                window.location.reload();
                return;
              }

              reject(error);
            }
          });
      };

      attempt(maxRetries);
    })
  );
}

export default lazyWithRetry;

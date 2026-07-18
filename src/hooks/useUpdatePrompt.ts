import { useState, useEffect } from 'react';

export function useUpdatePrompt() {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let waitingWorker: ServiceWorker | null = null;

    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg) return;

      // If a worker is already waiting, an update is ready
      if (reg.waiting) {
        waitingWorker = reg.waiting;
        setUpdateAvailable(true);
      }

      // Listen for new updates being installed
      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;

        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            // New update installed while an old SW is still active
            waitingWorker = newWorker;
            setUpdateAvailable(true);
          }
        });
      });
    });

    // Fires when a new SW takes over as the active controller
    const onControllerChange = () => {
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  const reload = () => {
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (reg?.waiting) {
        // Tell the waiting SW to skipWaiting → triggers controllerchange → reload
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    });
  };

  return { updateAvailable, reload };
}

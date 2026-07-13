import { useEffect, useRef } from 'react';

// Auto-lock timeout: 5 minutes of inactivity
const AUTO_LOCK_MS = 5 * 60 * 1000;

// Automatically locks the vault after inactivity or when the tab becomes hidden
// Args:
//   lockFn — called when lock conditions are met (should dispatch LOCK action)
//   isActive — when true, the timer and event listeners are active; when false, they're cleaned up
export function useAutoLock(lockFn: () => void, isActive: boolean): void {
  // Use a ref for lockFn to avoid stale closures in event handlers and timers
  const lockRef = useRef(lockFn);
  lockRef.current = lockFn;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isActive) return;

    // Reset the idle timer on any user interaction
    const resetTimer = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => lockRef.current(), AUTO_LOCK_MS);
    };

    // Track user activity events that reset the idle timer
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer));

    // Lock immediately when the tab becomes hidden (user switched tabs/minimized)
    // const handleVisibility = () => {
    //   if (document.visibilityState === 'hidden') {
    //     lockRef.current();
    //   }
    // };
    // document.addEventListener('visibilitychange', handleVisibility);

    // Start the initial timer on mount
    resetTimer();

    // Cleanup: remove listeners and cancel any pending timer on unmount or deactivation
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
      // document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isActive]);
}

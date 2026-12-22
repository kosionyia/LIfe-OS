"use client";

import { useEffect, useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function OfflineStatus() {
  const offline = useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);

  useEffect(() => {
    function preventOfflineSubmit(event: SubmitEvent) {
      if (navigator.onLine) return;
      event.preventDefault();
      event.stopPropagation();
    }
    window.addEventListener("submit", preventOfflineSubmit, true);
    return () => window.removeEventListener("submit", preventOfflineSubmit, true);
  }, []);

  return (
    <div role="status" className="sticky top-0 z-10">
      {offline && (
        <p className="bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          You’re offline. Reconnect to sign in or save changes.
        </p>
      )}
    </div>
  );
}

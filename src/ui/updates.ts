/**
 * Registers the service worker and handles app updates without interrupting
 * a game: a new version waits until the next deal (or the notice's button,
 * which is the same "New deal" action), then the page reloads into it.
 */

export interface Updates {
  /** Is a new version installed and waiting? */
  readonly waiting: () => boolean;
  /** Switch to the waiting version and reload. */
  readonly apply: () => void;
}

export function setUpUpdates(options: { onNewDeal: () => void; announce: (message: string) => void }): Updates {
  let registration: ServiceWorkerRegistration | undefined;
  let applying = false;
  const toast = document.querySelector<HTMLElement>("#update-toast");
  // Popover is Baseline newly available; without it, fall back to `hidden`.
  const hasPopover = Object.hasOwn(HTMLElement.prototype, "popover");
  const message = "A new version of Patience is ready. It loads when you start your next deal.";

  const show = () => {
    if (!toast || document.querySelector("dialog[open]")) return;
    if (hasPopover) toast.showPopover();
    else toast.hidden = false;
    // ariaNotify is new; fall back to the page's live region.
    const doc = document as Document & { ariaNotify?: (text: string) => void };
    if (doc.ariaNotify) doc.ariaNotify(`${message} Actions available.`);
    else options.announce(`${message} Actions available.`);
  };

  const watch = (worker: ServiceWorker | null) => {
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed" && navigator.serviceWorker.controller) show();
    });
  };

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker
      .register("./sw.js", { scope: "./" })
      .then((reg) => {
        registration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) show();
        watch(reg.installing);
        reg.addEventListener("updatefound", () => watch(reg.installing));
      })
      .catch(() => {
        // Offline support is a bonus; the game works without it.
      });
    // Reload only for an update this page asked for: the very first install
    // also changes the controller (clients.claim), and mustn't reload mid-game.
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (applying) location.replace(location.pathname);
    });
  }

  document.querySelector("#update-now")?.addEventListener("click", () => {
    if (toast && hasPopover) toast.hidePopover();
    else if (toast) toast.hidden = true;
    options.onNewDeal();
  });
  if (toast && !hasPopover) {
    toast.hidden = true;
    toast.querySelector("[popovertarget]")?.addEventListener("click", () => (toast.hidden = true));
  }

  return {
    waiting: () => Boolean(registration?.waiting && navigator.serviceWorker.controller),
    apply: () => {
      applying = true;
      registration?.waiting?.postMessage("skip-waiting");
    },
  };
}

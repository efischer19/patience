/**
 * Non-modal notice shown when the current board has no useful moves left.
 * Uses popover="manual" (with a `hidden` fallback) just like the update toast,
 * and stays dismissed until a new deal starts or the player escapes the stuck
 * state (e.g. via Undo) and becomes stuck again.
 */

export interface StuckNoticeOptions {
  readonly onUndo: () => void;
  readonly onRestart: () => void;
  readonly onNewDeal: () => void;
}

export interface StuckNotice {
  /**
   * Synchronize the notice with the latest board status.
   * Returns `true` if the notice freshly appeared on this transition (so callers
   * can fold it into the live-region announcement).
   */
  sync(state: { readonly stuck: boolean; readonly canUndo: boolean; readonly canRestart: boolean }): boolean;
  /** Reset dismissal state (call when starting or restarting a deal). */
  reset(): void;
  /** Hide the notice without marking it dismissed (e.g. while finishing/won). */
  hide(): void;
}

export function setUpStuckNotice(options: StuckNoticeOptions): StuckNotice {
  const toast = document.querySelector<HTMLElement>("#stuck-toast");
  const undoBtn = document.querySelector<HTMLButtonElement>("#stuck-undo");
  const restartBtn = document.querySelector<HTMLButtonElement>("#stuck-restart");
  const newBtn = document.querySelector<HTMLButtonElement>("#stuck-new");
  const closeBtn = document.querySelector<HTMLButtonElement>("#stuck-close");
  const hasPopover = Object.hasOwn(HTMLElement.prototype, "popover");

  let visible = false;
  let wasStuck = false;
  let dismissed = false;

  const hideEl = () => {
    if (!toast) return;
    if (hasPopover) {
      if (toast.matches(":popover-open")) toast.hidePopover();
    } else {
      toast.hidden = true;
    }
    visible = false;
  };

  const showEl = () => {
    if (!toast || document.querySelector("dialog[open]")) return false;
    if (hasPopover) {
      if (!toast.matches(":popover-open")) toast.showPopover();
    } else {
      toast.hidden = false;
    }
    visible = true;
    return true;
  };

  if (toast && !hasPopover) toast.hidden = true;

  undoBtn?.addEventListener("click", () => {
    options.onUndo();
  });
  restartBtn?.addEventListener("click", () => {
    hideEl();
    dismissed = false;
    wasStuck = false;
    options.onRestart();
  });
  newBtn?.addEventListener("click", () => {
    hideEl();
    dismissed = false;
    wasStuck = false;
    options.onNewDeal();
  });
  closeBtn?.addEventListener("click", () => {
    dismissed = true;
    hideEl();
  });

  return {
    sync({ stuck, canUndo, canRestart }) {
      if (undoBtn) undoBtn.hidden = !canUndo;
      if (restartBtn) restartBtn.hidden = !canRestart;

      if (!stuck) {
        wasStuck = false;
        dismissed = false;
        if (visible) hideEl();
        return false;
      }

      const newlyStuck = !wasStuck;
      wasStuck = true;
      if (dismissed) return false;
      const shown = showEl();
      return newlyStuck && shown;
    },
    reset() {
      wasStuck = false;
      dismissed = false;
      hideEl();
    },
    hide() {
      hideEl();
    },
  };
}

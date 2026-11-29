import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";

function DrawerMask({ onClose }: { onClose: () => void }) {
  const present = useIsPresent(),
    reduced = useReducedMotion();
  return (
    <motion.div
      data-drawer-backdrop
      inert={!present}
      aria-hidden="true"
      className="fixed inset-0 z-[80] bg-black/25"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.16 }}
      style={{ pointerEvents: present ? "auto" : "none" }}
      onClick={onClose}
    />
  );
}
function DrawerPanel({
  label,
  marker,
  children,
  width,
  onClose,
}: {
  label: string;
  marker?: string;
  children: ReactNode;
  width: number;
  onClose: () => void;
}) {
  const present = useIsPresent(),
    reduced = useReducedMotion();
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = root.current;
    (
      panel?.querySelector<HTMLElement>("[data-drawer-close]") ??
      panel?.querySelector<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled)") ??
      panel
    )?.focus({ preventScroll: true });
    return () => {
      if (
        previous?.isConnected &&
        (panel?.contains(document.activeElement) || document.activeElement === document.body)
      )
        previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <motion.aside
      ref={root}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      {...(marker ? { [marker]: "" } : {})}
      data-drawer-state={present ? "open" : "closing"}
      inert={!present}
      aria-hidden={!present || undefined}
      className="ui-surface fixed inset-y-0 right-0 z-[81] flex h-dvh max-w-full flex-col bg-ui-panel text-ui-text shadow-[-8px_0_24px_-12px_rgb(0_0_0/20%)] outline-none"
      style={{ width, pointerEvents: present ? "auto" : "none" }}
      initial={{ x: reduced ? 0 : "100%", opacity: reduced ? 1 : 0.7 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: reduced ? 0 : "100%", opacity: 0, transition: { duration: reduced ? 0 : 0.16 } }}
      transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
        if (event.key === "Tab") {
          const controls = [
            ...(root.current?.querySelectorAll<HTMLElement>(
              'button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]',
            ) || []),
          ].filter((element) => element.getClientRects().length > 0);
          if (!controls.length) {
            event.preventDefault();
            return;
          }
          if (event.shiftKey && document.activeElement === controls[0]) {
            event.preventDefault();
            controls.at(-1)?.focus();
          } else if (!event.shiftKey && document.activeElement === controls.at(-1)) {
            event.preventDefault();
            controls[0].focus();
          }
        }
      }}
    >
      {children}
    </motion.aside>
  );
}

/** The portal and presence host stay mounted so both panel and mask finish their exit. */
export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  label: string;
  marker?: string;
  width?: number;
  children: ReactNode;
}

export function Drawer({ open, onClose, label, marker, width = 380, children }: DrawerProps) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && <DrawerMask key="drawer-mask" onClose={onClose} />}
      {open && (
        <DrawerPanel
          key="drawer-panel"
          label={label}
          marker={marker}
          width={width}
          onClose={onClose}
        >
          {children}
        </DrawerPanel>
      )}
    </AnimatePresence>,
    document.body,
  );
}

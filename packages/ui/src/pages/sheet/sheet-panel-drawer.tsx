import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";

function DrawerSurface({
  children,
  onClose,
  wide,
}: {
  children: ReactNode;
  onClose: () => void;
  wide: boolean;
}) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    root.current
      ?.querySelector<HTMLButtonElement>("[data-sheet-panel-close]")
      ?.focus({ preventScroll: true });
    return () => {
      if (
        previous instanceof HTMLElement &&
        previous.isConnected &&
        (root.current?.contains(document.activeElement) || document.activeElement === document.body)
      )
        previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <motion.div
      ref={root}
      data-sheet-panel-overlay
      data-drawer-state={present ? "open" : "closing"}
      inert={!present}
      aria-hidden={!present || undefined}
      initial={{ x: reduced ? 0 : "100%", opacity: reduced ? 1 : 0.7 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: reduced ? 0 : "100%", opacity: 0, transition: { duration: reduced ? 0 : 0.16 } }}
      transition={{ duration: reduced ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] }}
      onKeyDown={(event) => {
        if (event.key === "Tab" && matchMedia("(max-width: 767px)").matches) {
          const controls = [
            ...(root.current?.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
            ) ?? []),
          ].filter((element) => element.getClientRects().length > 0);
          const first = controls[0],
            last = controls.at(-1);
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
      className="fixed inset-y-0 right-0 z-40 flex w-[min(100vw,360px)] bg-white shadow-[-8px_0_24px_-12px_rgb(0_0_0/20%)] md:absolute md:w-[360px] [&>aside]:static [&>aside]:w-full [&>aside]:shadow-none"
      style={{
        pointerEvents: present ? "auto" : "none",
        width: `min(100vw, ${wide ? 440 : 400}px)`,
      }}
    >
      {children}
    </motion.div>
  );
}

function DrawerBackdrop({ onClose }: { onClose: () => void }) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  return (
    <motion.div
      key="panel-backdrop"
      aria-hidden="true"
      inert={!present}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.16 }}
      style={{ pointerEvents: present ? "auto" : "none" }}
      className="fixed inset-0 z-30 bg-black/20 md:hidden"
      onClick={onClose}
    />
  );
}

/** Keep the host mounted so closing panels retain their content through exit. */
export function SheetPanelDrawer({
  open,
  children,
  onClose,
  wide = false,
}: {
  open: boolean;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  return (
    <AnimatePresence>
      {open && <DrawerBackdrop key="panel-backdrop" onClose={onClose} />}
      {open && (
        <DrawerSurface key="panel-drawer" onClose={onClose} wide={wide}>
          {children}
        </DrawerSurface>
      )}
    </AnimatePresence>
  );
}

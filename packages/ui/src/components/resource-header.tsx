import { AnimatedIcon } from "@folio/components/animated-icon";
import { AnimatePresence, motion, useReducedMotion, useIsPresent } from "motion/react";
import { SidebarVisibilityContext } from "./sidebar-visibility";
import { forwardRef, useContext, type ReactNode } from "react";
import { DocColorIcon, SheetColorIcon } from "@folio/components/resource-icons";
import { Tooltip } from "@folio/components/tooltip";
import { controlFocus } from "@folio/components/styles";

export const resourceTitleControl = `min-w-0 truncate rounded px-1 text-left text-[14px] font-semibold leading-5 text-ui-text hover:bg-ui-hover ${controlFocus}`;
export const resourceHeaderAction = `inline-flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-md px-2 text-xs text-ui-muted hover:bg-ui-hover hover:text-ui-accent ${controlFocus}`;

const HeaderProfile = forwardRef<HTMLDivElement, { children: ReactNode }>(function HeaderProfile(
  { children },
  ref,
) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  return (
    <motion.div
      ref={ref}
      data-header-profile
      data-profile-state={present ? "visible" : "leaving"}
      inert={!present}
      aria-hidden={!present || undefined}
      className="flex size-7 shrink-0 items-center justify-end"
      initial={reduced ? false : { opacity: 0, x: 8, scale: 0.92 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 5, scale: 0.95, transition: { duration: reduced ? 0 : 0.12 } }}
      transition={{
        duration: reduced ? 0 : 0.22,
        delay: reduced ? 0 : 0.08,
        ease: [0.22, 1, 0.36, 1],
      }}
      style={{ willChange: "transform, opacity", pointerEvents: present ? "auto" : "none" }}
    >
      {children}
    </motion.div>
  );
});

export function ResourceHeader({
  kind,
  title,
  titleAction,
  context,
  status,
  onHome,
  children,
  profile,
}: {
  kind: "doc" | "sheet";
  title: ReactNode;
  titleAction?: ReactNode;
  context?: ReactNode;
  status: ReactNode;
  onHome: () => void;
  children: ReactNode;
  profile?: ReactNode;
}) {
  const sidebarVisible = useContext(SidebarVisibilityContext);
  const reduced = useReducedMotion();
  const Icon = kind === "doc" ? DocColorIcon : SheetColorIcon;
  return (
    <header
      data-resource-header={kind}
      data-sheet-header={kind === "sheet" ? "" : undefined}
      className="flex h-[52px] min-w-0 shrink-0 items-center gap-2 border-b border-ui-border bg-ui-panel px-3 sm:gap-4"
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <Tooltip title="返回工作台">
          <button
            type="button"
            aria-label="返回工作台"
            onClick={onHome}
            className={`grid size-7 shrink-0 place-items-center rounded-md text-ui-accent hover:bg-ui-accent-soft ${controlFocus}`}
          >
            <AnimatedIcon effect={kind === "doc" ? "document" : "sheet"}>
              <Icon size={21} />
            </AnimatedIcon>
          </button>
        </Tooltip>
        <div className="flex min-w-0 items-center gap-0.5">
          {title}
          {titleAction}
        </div>
        <div className="hidden min-w-0 items-center gap-1 xl:flex">{context}</div>
      </div>
      <motion.div
        className="relative flex shrink-0 items-center gap-0.5 sm:gap-1"
        layout={reduced ? false : "position"}
        layoutDependency={sidebarVisible}
        transition={{ layout: { duration: reduced ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] } }}
      >
        <div className="mr-0.5 flex shrink-0 items-center sm:mr-2">{status}</div>
        {children}
        <AnimatePresence initial={false} mode="popLayout">
          {!sidebarVisible && profile && <HeaderProfile key="profile">{profile}</HeaderProfile>}
        </AnimatePresence>
      </motion.div>
    </header>
  );
}

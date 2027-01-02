import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, Info, type LucideIcon } from "lucide-react";

interface MenuProps {
  label: string;
  trigger: ReactNode;
  triggerClassName: string;
  side: "top" | "bottom";
  align?: "left" | "right";
  /** Extra classes for the popover, such as its width. */
  popoverClassName?: string;
  className?: string;
  /** Lets submenus stick out of the popover, which then cannot scroll. */
  hasSubmenus?: boolean;
  /** Places the popover on the window, so that a scrolling list around the trigger does not cut it off. */
  floating?: boolean;
  /** Off where the trigger already shows the label as text. */
  tooltip?: boolean;
  /** Tooltip text, where it should be shorter than the label. */
  tip?: string;
  tooltipSide?: "top";
  /** Ctrl+Shift and this key open and close the menu. */
  openKey?: string;
  children: (close: () => void) => ReactNode;
}

export function Menu({ label, trigger, triggerClassName, side, align = "left", popoverClassName = "", className = "", hasSubmenus = false, floating = false, tooltip = true, tip = label, tooltipSide, openKey, children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [maxHeight, setMaxHeight] = useState<number>();
  const [position, setPosition] = useState<{ left: number; top: number; minWidth?: number }>();

  useEffect(() => {
    if (!openKey) return;
    function onKey(e: KeyboardEvent) {
      if (!e.ctrlKey || !e.shiftKey || e.altKey || e.key.toUpperCase() !== openKey) return;
      e.preventDefault(); // the web view would open its developer tools on Ctrl+Shift+I
      if (!e.repeat && !document.querySelector("dialog[open]")) setOpen((v) => !v);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openKey]);

  // Scroll inside the popover rather than run past the window edge
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const rect = triggerRef.current!.getBoundingClientRect();
      if (floating) {
        const box = popoverRef.current!;
        const below = rect.bottom + 4;
        const fits = below + box.offsetHeight <= window.innerHeight - 8;
        // Aligned right, it ends under the trigger and stays as narrow as the space to its left
        const room = rect.right - 8;
        setPosition({
          left: align === "right" ? Math.max(8, rect.right - Math.min(box.offsetWidth, room)) : Math.min(rect.left, window.innerWidth - box.offsetWidth - 8),
          minWidth: align === "right" ? Math.min(220, room) : undefined,
          top: fits ? below : Math.max(8, rect.top - 4 - box.offsetHeight),
        });
      }
      setMaxHeight((side === "bottom" ? window.innerHeight - rect.bottom : rect.top) - 16);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, side, align, floating]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const items = popoverRef.current?.querySelectorAll<HTMLButtonElement>("[data-shortcut]") ?? [];
      const item = [...items].find((el) => el.dataset.shortcut!.toLowerCase() === e.key.toLowerCase());
      if (!item) return;
      e.preventDefault();
      item.click();
    }
    // A floating popover would stay behind when the list under it moves
    function onScroll(e: Event) {
      if (floating && (e.target as Node).contains(rootRef.current) && !popoverRef.current?.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, floating]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        data-tip={tooltip ? tip : undefined}
        data-tip-side={tooltipSide}
        data-tip-keys={openKey && `Ctrl+Shift+${openKey}`}
        aria-keyshortcuts={openKey && `Control+Shift+${openKey}`}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${triggerClassName} ${open ? "bg-active!" : ""}`}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={popoverRef}
          style={floating ? (position ?? { left: 0, top: 0 }) : hasSubmenus ? undefined : { maxHeight }}
          className={`${floating ? "fixed" : "absolute"} z-50 min-w-[220px] ${hasSubmenus ? "" : "overflow-y-auto"} rounded-xl border border-line bg-canvas p-1 shadow-[0_8px_28px_rgba(0,0,0,0.12)] ${
            floating ? "" : `${side === "bottom" ? "top-full mt-1.5" : "bottom-full mb-1.5"} ${align === "left" ? "left-0" : "right-0"}`
          } ${popoverClassName}`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  icon?: LucideIcon;
  label: string;
  hint?: string;
  /** A small grey label after the text, with more about it in a tooltip. */
  badge?: string;
  badgeTip?: string;
  /** Short text at the right edge, such as a keyboard shortcut. */
  trailing?: string;
  /** A key that picks this item while the menu is open. */
  shortcut?: string;
  danger?: boolean;
  checked?: boolean;
  onClick: () => void;
}

export function MenuItem({ icon: Icon, label, hint, badge, badgeTip, trailing, shortcut, danger, checked, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      data-shortcut={shortcut}
      aria-keyshortcuts={shortcut}
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1 text-left text-[14px]/5 hover:bg-hover ${danger ? "text-danger" : "text-ink"}`}
    >
      {Icon && <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate">{label}</span>
          {badge && (
            <span data-tip={badgeTip} className="flex shrink-0 items-center gap-1 rounded-full bg-hover px-2 text-[12px] text-muted">
              <Info className="h-3 w-3" />
              {badge}
            </span>
          )}
        </span>
        {hint && <span className="block truncate text-[11.5px] text-faint">{hint}</span>}
      </span>
      {(trailing ?? shortcut) && !(checked && !trailing) && <span className="shrink-0 text-[13px] text-faint">{trailing ?? shortcut}</span>}
      {checked && <Check className="h-4 w-4 shrink-0 text-[#2c84db]" />}
    </button>
  );
}

/** A row that opens more rows beside it, on hover or click. Needs hasSubmenus on the menu. */
export function MenuSub({ icon: Icon, label, value, children }: { icon?: LucideIcon; label: string; value?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [toLeft, setToLeft] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // Open to the left when the window ends on the right, and move up when the list would run past the bottom of the window
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!open || !box) return;
    if (box.getBoundingClientRect().right > window.innerWidth - 8) setToLeft(true);
    const over = box.getBoundingClientRect().bottom - (window.innerHeight - 8);
    if (over > 0) box.style.marginTop = `${-over}px`;
  }, [open]);

  return (
    <div className="relative" onPointerEnter={() => setOpen(true)} onPointerLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1 text-left text-[14px]/5 text-ink hover:bg-hover ${open ? "bg-hover" : ""}`}
      >
        {Icon && <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />}
        <span className="flex-1">{label}</span>
        {value && <span className="shrink-0 text-[13px] text-faint">{value}</span>}
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" />
      </button>
      {open && (
        // The padding keeps the pointer inside while it crosses the gap
        <div className={`absolute top-0 z-50 ${toLeft ? "right-full pr-2" : "left-full pl-2"}`}>
          <div ref={boxRef} className="max-h-[60vh] max-w-[260px] min-w-[180px] overflow-y-auto rounded-xl border border-line bg-canvas p-1 shadow-[0_8px_28px_rgba(0,0,0,0.12)]">{children}</div>
        </div>
      )}
    </div>
  );
}

export function MenuHeading({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pt-2 pb-1 text-[11.5px] text-faint">{children}</div>;
}

export function MenuDivider() {
  return <div className="mx-2.5 my-1.5 h-px bg-line" />;
}

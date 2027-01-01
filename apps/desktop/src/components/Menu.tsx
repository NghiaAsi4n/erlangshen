import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";

interface MenuProps {
  label: string;
  trigger: ReactNode;
  triggerClassName: string;
  /** Position of the popover relative to the trigger, e.g. "bottom-full left-0 mb-1". */
  placement: string;
  className?: string;
  children: (close: () => void) => ReactNode;
}

export function Menu({ label, trigger, triggerClassName, placement, className = "", children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    }
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        title={label}
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${triggerClassName} ${open ? "bg-hover" : ""}`}
      >
        {trigger}
      </button>
      {open && (
        <div
          className={`absolute z-50 max-h-[60vh] min-w-[220px] overflow-y-auto rounded-xl border border-line bg-canvas p-1 shadow-[0_8px_28px_rgba(0,0,0,0.12)] ${placement}`}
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
  checked?: boolean;
  onClick: () => void;
}

export function MenuItem({ icon: Icon, label, hint, checked, onClick }: MenuItemProps) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-hover"
    >
      {Icon && <Icon className="h-4 w-4 shrink-0 text-muted" />}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {hint && <span className="block truncate text-[11.5px] text-faint">{hint}</span>}
      </span>
      {checked && <Check className="h-4 w-4 shrink-0" />}
    </button>
  );
}

export function MenuHeading({ children }: { children: ReactNode }) {
  return <div className="px-2.5 pt-2 pb-1 text-[11.5px] text-faint">{children}</div>;
}

export function MenuDivider() {
  return <div className="mx-2 my-1 h-px bg-line" />;
}

import { t } from "../i18n";

const MIN = 220;
const MAX = 340;
const DEFAULT = 248;

/** A width inside the limits. Anything that is not a width gives the default. */
export function sidebarWidth(value: unknown): number {
  const width = Number(value);
  return width > 0 ? Math.min(MAX, Math.max(MIN, Math.round(width))) : DEFAULT;
}

/** The right edge of the sidebar: drag it or use the arrow keys to resize, double-click to reset. */
export function SidebarResizer({ width, onResize }: { width: number; onResize: (width: number) => void }) {
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t("Đổi độ rộng thanh bên", "Resize the sidebar")}
      aria-valuenow={width}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      onPointerDown={(e) => {
        if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        // The sidebar starts at the left edge of the window
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onResize(sidebarWidth(Math.max(1, e.clientX)));
      }}
      onDoubleClick={() => onResize(DEFAULT)}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -10, ArrowRight: 10 }[e.key];
        if (!step) return;
        e.preventDefault();
        onResize(sidebarWidth(width + step));
      }}
      className="group/edge absolute inset-y-0 -right-1 z-20 w-2 cursor-col-resize touch-none outline-none"
    >
      <div className="ml-[2px] h-full w-[3px] bg-transparent transition-colors group-hover/edge:bg-edge group-focus-visible/edge:bg-edge group-active/edge:bg-edge" />
    </div>
  );
}

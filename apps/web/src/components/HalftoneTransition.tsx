interface HalftoneTransitionProps {
  direction: "dark-to-light" | "light-to-dark";
}

/**
 * Silky Vintage Film Dissolve (replaces coarse stepped barcode dots)
 * Smooth multi-stop archival gradient + subtle micro-dust veil + continuous 1px center axis
 */
export function HalftoneTransition({ direction }: HalftoneTransitionProps) {
  const isToLight = direction === "dark-to-light";

  return (
    <div
      aria-hidden="true"
      className="relative h-24 w-full overflow-hidden select-none"
      style={{
        background: isToLight
          ? "linear-gradient(180deg, #000000 0%, #141311 32%, #4a4842 62%, #b9b5ab 84%, #eae6dc 100%)"
          : "linear-gradient(180deg, #eae6dc 0%, #b9b5ab 16%, #4a4842 38%, #141311 68%, #000000 100%)",
      }}
    >
      {/* Ultra-fine archival dust grain (zero coarse dots or horizontal stripes) */}
      <div className="film-grain-dark pointer-events-none absolute inset-0 opacity-30 mix-blend-overlay" />
      {/* Continuous 1px architectural center registration axis */}
      <div
        className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2"
        style={{
          background: isToLight
            ? "linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(0,0,0,0.22) 100%)"
            : "linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.28) 100%)",
        }}
      />
    </div>
  );
}

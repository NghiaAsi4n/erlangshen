"use client";

interface CinemaFrameProps {
  src: string;
  alt: string;
  timecode?: string;
  stock?: string;
  imgClassName?: string;
  imgStyle?: React.CSSProperties;
  selectiveColor?: boolean;
  focalCenterpiece?: boolean;
  children?: React.ReactNode;
}

/**
 * 35mm / IMAX Film Frame with:
 * - Stippled analog film grain + micro-dither
 * - Balanced anamorphic lens vignette preserving shadow detail
 * - Optional `focalCenterpiece` mode (A + B): muted 65mm theatrical color grade +
 *   always-on IMAX director's viewfinder brackets locking onto the eye line.
 */
export function CinemaFrame({
  src,
  alt,
  timecode = "00:01:24:08",
  stock = "35MM · 24FPS",
  imgClassName = "",
  imgStyle,
  selectiveColor = false,
  focalCenterpiece = false,
  children,
}: CinemaFrameProps) {
  const filterClass = focalCenterpiece
    ? "grayscale-[22%] saturate-[0.84] contrast-[1.08] brightness-[1.22] group-hover:grayscale-[6%] group-hover:saturate-[0.95] group-hover:brightness-[1.26]"
    : selectiveColor
      ? "grayscale contrast-[1.12] brightness-[1.04] group-hover:grayscale-[35%] group-hover:saturate-[0.85] group-hover:brightness-[1.08]"
      : "grayscale contrast-[1.15] brightness-[1.02] group-hover:grayscale-[35%] group-hover:saturate-[0.85] group-hover:brightness-[1.08]";

  const cornerVisibility = focalCenterpiece
    ? "opacity-75 group-hover:opacity-100"
    : "opacity-0 group-hover:opacity-100";

  return (
    <div
      className={`group relative h-full w-full overflow-hidden bg-black ${
        focalCenterpiece ? "border border-white/30" : ""
      }`}
    >
      <img
        src={src}
        alt={alt}
        style={imgStyle}
        className={`h-full w-full object-cover transition-all duration-700 ease-out group-hover:scale-[1.03] ${filterClass} ${imgClassName}`}
      />

      {/* Per-image 35mm film grain & micro-dither */}
      <div aria-hidden="true" className="cinema-still-grain pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="cinema-still-dither pointer-events-none absolute inset-0" />

      {/* Balanced anamorphic lens vignette (preserves shadow eye detail) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: focalCenterpiece
            ? "radial-gradient(ellipse at center, rgba(0,0,0,0) 60%, rgba(0,0,0,0.22) 88%, rgba(0,0,0,0.48) 100%)"
            : "radial-gradient(ellipse at center, rgba(0,0,0,0) 56%, rgba(0,0,0,0.28) 86%, rgba(0,0,0,0.58) 100%)",
        }}
      />

      {/* Viewfinder corner crop marks */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 border-l border-t border-white/80 transition-opacity duration-300 ${cornerVisibility}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 border-r border-t border-white/80 transition-opacity duration-300 ${cornerVisibility}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 border-b border-l border-white/80 transition-opacity duration-300 ${cornerVisibility}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 border-b border-r border-white/80 transition-opacity duration-300 ${cornerVisibility}`}
      />

      {/* Director's IMAX eye-line focus reticle for the Hero centerpiece */}
      {focalCenterpiece && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[34%] z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-16 opacity-65 transition-opacity duration-500 group-hover:opacity-95"
          >
            <span className="h-5 w-2.5 border-y border-l border-white/75" />
            <span className="h-1.5 w-1.5 rounded-full border border-white/70" />
            <span className="h-5 w-2.5 border-y border-r border-white/75" />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2.5 left-7 z-20 font-mono-tech text-[9px] uppercase tracking-[0.22em] text-white/75"
          >
            FOCUS LOCK · 65MM IMAX
          </div>
        </>
      )}

      {/* 24FPS timecode HUD */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute right-3 top-2.5 z-20 font-mono-tech text-[9px] tracking-[0.16em] text-white/80 transition-opacity duration-300 ${cornerVisibility}`}
      >
        {stock} · {timecode}
      </div>

      {children}
    </div>
  );
}

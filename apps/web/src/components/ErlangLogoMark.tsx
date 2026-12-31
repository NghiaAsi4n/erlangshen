interface ErlangLogoMarkProps {
  className?: string;
  "aria-label"?: string;
}

/**
 * ERLANG SHEN — Concept 3: Mid-Century American Cinema Hardware Emblem
 * Fuses Nhị Lang Thần's twin crescent halberd blades and vertical spear needle
 * with a central 35mm optical lens aperture / Third Eye.
 * Color is controlled via CSS text color (Matte Ochre Brass #C49A45 on dark, #0E0E0E ink on archival paper).
 */
export function ErlangLogoMark({ className = "h-5 w-auto", "aria-label": ariaLabel }: ErlangLogoMarkProps) {
  return (
    <svg
      viewBox="0 0 200 220"
      className={`fill-current ${className}`}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    >
      {/* Left crescent halberd blade */}
      <path d="M 65 44 C 20 72, 20 148, 65 176 C 57 151, 61 134, 77 123 L 77 97 C 61 86, 57 69, 65 44 Z" />

      {/* Right crescent halberd blade */}
      <path d="M 135 44 C 180 72, 180 148, 135 176 C 143 151, 139 134, 123 123 L 123 97 C 139 86, 143 69, 135 44 Z" />

      {/* Central vertical spear needle + almond optical aperture cutout */}
      <path
        fillRule="evenodd"
        d="M 100 10 L 106.5 58 C 115.5 74, 120.5 92, 120.5 110 C 120.5 128, 115.5 146, 106.5 162 L 100 210 L 93.5 162 C 84.5 146, 79.5 128, 79.5 110 C 79.5 92, 84.5 74, 93.5 58 Z M 100 69 C 110.5 82.5, 113.5 96, 113.5 110 C 113.5 124, 110.5 137.5, 100 151 C 89.5 137.5, 86.5 124, 86.5 110 C 86.5 96, 89.5 82.5, 100 69 Z"
      />

      {/* Inner optical lens ring (Third Eye / aperture iris) */}
      <path
        fillRule="evenodd"
        d="M 100 96.5 A 13.5 13.5 0 1 0 100 123.5 A 13.5 13.5 0 1 0 100 96.5 Z M 100 101 A 9 9 0 1 1 100 119 A 9 9 0 1 1 100 101 Z"
      />
    </svg>
  );
}

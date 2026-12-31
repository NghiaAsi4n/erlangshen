interface EditorialHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  meta?: string;
  light?: boolean;
}

export function EditorialHeader({ eyebrow, title, description, meta, light = false }: EditorialHeaderProps) {
  const borderClass = light ? "border-black/20" : "border-white/20";
  const nodeClass = light ? "bg-black" : "bg-white";
  const mutedClass = light ? "text-black/60" : "text-white/60";
  const eyebrowClass = light ? "text-black/70" : "text-[#10b981]";

  return (
    <div className={`relative border-b pb-10 ${borderClass}`}>
      <span aria-hidden="true" className={`absolute -bottom-[3px] left-0 size-[5px] ${nodeClass}`} />
      <span aria-hidden="true" className={`absolute -bottom-[3px] right-0 size-[5px] ${nodeClass}`} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`font-mono-tech text-[11px] uppercase tracking-[0.28em] ${eyebrowClass}`}>{eyebrow}</p>
        {meta && (
          <span className={`font-mono-tech text-[11px] uppercase tracking-[0.18em] ${mutedClass}`}>{meta}</span>
        )}
      </div>
      <h1 className="mt-4 font-eurostile-extended text-3xl font-bold uppercase leading-tight tracking-[0.06em] sm:text-5xl">
        {title}
      </h1>
      {description && <p className={`mt-4 max-w-2xl text-sm leading-relaxed sm:text-base ${mutedClass}`}>{description}</p>}
    </div>
  );
}

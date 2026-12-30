"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import gsap from "gsap";

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "LOCAL INGESTION",
    desc: "Erlang Shen runs local-first on your machine: high-speed video ingestion, shot detection, and local speech indexing before anything is cut.",
    img: "/cinema/subway.jpg",
  },
  {
    num: "02",
    title: "SCRIPT GENERATION",
    desc: "Every scene holds a story. ERLANG SHEN transforms dialogue and context into engaging narration, shaped around your creative vision.",
    img: "/cinema/portrait.jpg",
  },
  {
    num: "03",
    title: "SCENE BREAKDOWN",
    desc: "Find the moments that matter. AI analyzes each scene and matches key visuals to the story with frame-accurate cuts.",
    img: "/cinema/hallway.jpg",
  },
  {
    num: "04",
    title: "VOICE GEN",
    desc: "Turn your script into natural-sounding narration. Choose your Vbee voice, adjust the pace, and align narration with every scene.",
    img: "/cinema/office.jpg",
  },
  {
    num: "05",
    title: "VIDEO EDIT",
    desc: "Fine-tune every scene. Rearrange clips, adjust cuts, and bring your story together before exporting the final MP4 with local FFmpeg.",
    img: "/cinema/rider.jpg",
  },
];

function DesktopFlowRedirector() {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const flow = (searchParams.get("desktop_flow") ?? searchParams.get("flow") ?? "").trim();
    if (flow) {
      router.replace(`/desktop-auth?flow=${encodeURIComponent(flow)}`);
    }
  }, [searchParams, router]);

  return null;
}

export default function HomePage() {
  const heroRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const updateScale = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const s = Math.min(vw / 1600, vh / 832);
      setScale(Math.max(0.55, Math.min(1.15, s)));
    };
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  useEffect(() => {
    if (!heroRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from(".hero-fade", {
        opacity: 0,
        y: 12,
        duration: 0.7,
        stagger: 0.05,
        ease: "power2.out",
        clearProps: "transform,opacity",
      });
    }, heroRef);
    return () => ctx.revert();
  }, []);

  return (
    <div className="w-full bg-black text-white">
      <Suspense fallback={null}>
        <DesktopFlowRedirector />
      </Suspense>

      {/* SECTION 1: EDITORIAL MONOCHROME HERO COLLAGE (1600x832 scaled canvas) */}
      <section
        ref={heroRef}
        className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-black pt-16 lg:h-screen lg:pt-0"
      >
        {/* Mobile Layout */}
        <div className="font-eurostile flex w-full flex-col gap-6 px-6 pb-16 pt-10 text-white lg:hidden">
          <div className="relative aspect-[2.55/1] w-full overflow-hidden">
            <img src="/cinema/subway.jpg" alt="Film scene" className="h-full w-full object-cover grayscale contrast-125" />
          </div>
          <div>
            <p className="text-right text-base text-white/80">with AI</p>
            <h1 className="text-5xl font-normal uppercase leading-none tracking-wide">CREATIVE</h1>
            <p className="mt-2 text-2xl uppercase leading-none tracking-[0.08em] text-white/95">FILM FOR YOU</p>
          </div>
          <div className="relative aspect-[2/1] w-full overflow-hidden">
            <img src="/cinema/portrait.jpg" alt="Film scene" className="h-full w-full object-cover grayscale contrast-125" />
          </div>
          <p className="text-sm leading-relaxed text-white/70">
            Every film already holds its story. ERLANG SHEN finds it, scripts it and gives it a voice.
          </p>
        </div>

        {/* Desktop 1600x832 Architectural Grid Collage */}
        <div
          className="relative hidden flex-none lg:block"
          style={{
            width: 1600,
            height: 832,
            transform: `scale(${scale})`,
            transformOrigin: "center center",
          }}
        >
          {/* Architectural 1px White Hairline Rules */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bg-white/35"
            style={{ left: 100, top: 0, width: 1, height: 270 }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bg-white/45 z-20"
            style={{ left: 884, top: 33, width: 1, height: 799 }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bg-white/45 z-20"
            style={{ left: 206, top: 470, width: 1800, height: 1 }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bg-white/45 z-20"
            style={{ left: -400, top: 594, width: 1284, height: 1 }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bg-white/35 z-20"
            style={{ left: -400, top: 742, width: 606, height: 1 }}
          />

          {/* Top-left Subway Still */}
          <div
            className="hero-fade group absolute overflow-hidden grayscale contrast-125 transition-all duration-700 ease-out hover:grayscale-0 hover:contrast-100"
            style={{ left: 100, top: 90, width: 440, height: 172 }}
          >
            <img src="/cinema/subway.jpg" alt="Film scene" className="h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 bg-black/15 mix-blend-multiply" />
          </div>

          {/* Hero Typography */}
          <div
            className="hero-fade absolute font-eurostile text-right text-[18px] font-normal text-white/80 z-20"
            style={{ left: 100, top: 290, width: 440 }}
          >
            with AI
          </div>
          <h1
            className="hero-fade absolute font-eurostile text-[92px] font-normal tracking-wide text-white leading-none uppercase z-20"
            style={{ left: 100, top: 313 }}
          >
            CREATIVE
          </h1>
          <h2
            className="hero-fade absolute font-eurostile text-[36px] font-normal tracking-[0.08em] text-white/95 uppercase leading-none z-20"
            style={{ left: 100, top: 416 }}
          >
            FILM FOR YOU
          </h2>

          {/* Mid-left Office Portrait */}
          <div
            className="hero-fade group absolute overflow-hidden grayscale contrast-125 transition-all duration-700 ease-out hover:grayscale-0 hover:contrast-100"
            style={{ left: 206, top: 468, width: 334, height: 126 }}
          >
            <img src="/cinema/office.jpg" alt="Film scene" className="h-full w-full object-cover object-[center_26%]" />
            <div className="pointer-events-none absolute inset-0 bg-black/25 mix-blend-multiply" />
          </div>

          {/* Bottom-left Couple Silhouette */}
          <div
            className="hero-fade group absolute overflow-hidden grayscale contrast-125 transition-all duration-700 ease-out hover:grayscale-0 hover:contrast-100"
            style={{ left: 99, top: 594, width: 107, height: 148 }}
          >
            <img src="/cinema/couple.jpg" alt="Film scene" className="h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 bg-black/20 mix-blend-multiply" />
          </div>

          {/* Left Quote */}
          <div
            className="hero-fade absolute font-grotesk text-xs leading-relaxed text-white/60 text-right z-20"
            style={{ left: 280, top: 670, width: 260 }}
          >
            Every film already holds its story.
          </div>

          {/* Center-top Vertical Hallway */}
          <div
            className="hero-fade group absolute overflow-hidden grayscale contrast-125 transition-all duration-700 ease-out hover:grayscale-0 hover:contrast-100"
            style={{ left: 630, top: 33, width: 254, height: 373 }}
          >
            <img src="/cinema/hallway.jpg" alt="Film scene" className="h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 bg-black/20 mix-blend-multiply" />
          </div>

          {/* Top-right Wide Portrait + Embedded Quote */}
          <div
            className="hero-fade group absolute overflow-hidden grayscale contrast-125 transition-all duration-700 ease-out hover:grayscale-0 hover:contrast-100"
            style={{ left: 941, top: 90, width: 593, height: 316 }}
          >
            <img src="/cinema/portrait.jpg" alt="Film scene" className="h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 bg-black/20 mix-blend-multiply" />
            <div
              className="absolute font-grotesk text-xs leading-relaxed text-white/75 z-20"
              style={{ left: 24, bottom: 24, width: 260 }}
            >
              ERLANG SHEN finds it, scripts it and gives it a voice.
            </div>
          </div>

          {/* Bottom-center Mask / Face Still */}
          <div
            className="hero-fade group absolute overflow-hidden grayscale contrast-125 transition-all duration-700 ease-out hover:grayscale-0 hover:contrast-100"
            style={{ left: 625, top: 449, width: 693, height: 337 }}
          >
            <img src="/cinema/mask.jpg" alt="Film scene" className="h-full w-full object-cover object-top" />
            <div className="pointer-events-none absolute inset-0 bg-black/25 mix-blend-multiply" />
          </div>

          {/* Highlighted Color Eye-Target Detail Box */}
          <div
            className="hero-fade absolute overflow-hidden border border-white/50 z-10"
            style={{ left: 672, top: 470, width: 212, height: 124 }}
          >
            <img
              src="/cinema/mask.jpg"
              alt="Film scene detail"
              className="h-full w-full object-cover scale-125 contrast-125 saturate-150"
              style={{ filter: "hue-rotate(-18deg) contrast(1.25) brightness(0.92)" }}
            />
          </div>

          {/* Bottom-right Rider Still */}
          <div
            className="hero-fade group absolute overflow-hidden grayscale contrast-125 transition-all duration-700 ease-out hover:grayscale-0 hover:contrast-100"
            style={{ left: 1355, top: 518, width: 179, height: 224 }}
          >
            <img src="/cinema/rider.jpg" alt="Film scene" className="h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-0 bg-black/20 mix-blend-multiply" />
          </div>
        </div>
      </section>

      {/* SECTION 2: WARM PAPER STATEMENT (#f2f2ee) WITH ARCHITECTURAL INTERSECTION DOTS */}
      <section
        className="relative flex h-[78vh] min-h-[520px] w-full items-center justify-center overflow-hidden text-black selection:bg-black selection:text-white"
        style={{ backgroundColor: "rgb(242, 242, 238)" }}
      >
        <div className="relative z-20 mx-auto flex w-full max-w-4xl flex-col items-center justify-center px-6">
          <div className="relative w-full max-w-[780px] py-16">
            {/* Horizontal rules */}
            <div className="pointer-events-none absolute inset-x-[-2000px] top-[58px] h-px bg-black/45" />
            <div className="pointer-events-none absolute inset-x-[-2000px] bottom-[58px] h-px bg-black/45" />
            {/* Vertical rules */}
            <div className="pointer-events-none absolute left-[220px] top-0 bottom-0 hidden w-px bg-black/45 sm:block" />
            <div className="pointer-events-none absolute right-[80px] top-[58px] bottom-[58px] hidden w-px bg-black/45 sm:block" />
            {/* Intersection dots */}
            <span className="pointer-events-none absolute left-[218px] top-[56px] hidden size-[5px] rounded-full bg-black sm:block" />
            <span className="pointer-events-none absolute left-[218px] bottom-[56px] hidden size-[5px] rounded-full bg-black sm:block" />
            <span className="pointer-events-none absolute right-[78px] top-[56px] hidden size-[5px] rounded-full bg-black sm:block" />
            <span className="pointer-events-none absolute right-[78px] bottom-[56px] hidden size-[5px] rounded-full bg-black sm:block" />

            <p className="font-eurostile text-center text-2xl tracking-[0.06em] text-[#707070] sm:pl-[140px] sm:text-left sm:text-4xl">
              WHAT CAN YOU DO !
            </p>
            <div className="my-5 flex flex-wrap items-center justify-center gap-5 sm:justify-start sm:pl-[86px]">
              <span className="font-eurostile text-2xl font-bold sm:text-4xl">with</span>
              <span className="font-eurostile-extended text-2xl font-bold tracking-[0.08em] sm:text-4xl">
                ERLANG SHEN
              </span>
            </div>
            <p className="font-eurostile text-center text-2xl tracking-[0.06em] text-[#707070] sm:pl-[140px] sm:text-left sm:text-4xl">
              WHAT CAN YOU DO !
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 3: 5-STAGE ARCHITECTURAL PIPELINE ON PURE BLACK */}
      <section id="workflow" className="relative w-full overflow-hidden bg-black py-24 text-white">
        <div className="relative mx-auto max-w-6xl px-6 md:px-12">
          {/* Center vertical axis */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 top-0 hidden w-px bg-white/35 md:block"
          />

          <div className="space-y-24">
            {WORKFLOW_STEPS.map((step, idx) => {
              const isRight = idx % 2 === 1;
              return (
                <div
                  key={step.num}
                  className="relative grid items-center gap-8 md:grid-cols-2 md:gap-16"
                >
                  {/* Square intersection node on center axis */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 hidden size-[7px] -translate-x-1/2 -translate-y-1/2 bg-white md:block"
                  />

                  <div className={isRight ? "md:order-2" : "md:text-right"}>
                    <span className="font-mono-tech text-xs tracking-[0.25em] text-white/55">
                      {step.num}
                    </span>
                    <h3 className="mt-2 font-eurostile-extended text-2xl font-normal uppercase tracking-[0.08em] text-white">
                      {step.title}
                    </h3>
                    <p className="mt-4 text-sm leading-relaxed text-white/65">{step.desc}</p>
                  </div>

                  <div className={isRight ? "md:order-1" : ""}>
                    <div className="relative aspect-[16/9] w-full overflow-hidden border border-white/20 bg-neutral-950">
                      <img
                        src={step.img}
                        alt={step.title}
                        className="h-full w-full object-cover grayscale contrast-125 transition-all duration-700 hover:grayscale-0 hover:contrast-100"
                      />
                      <div aria-hidden="true" className="cinema-scanlines pointer-events-none absolute inset-0 opacity-45" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 4: PRODUCT SHOWCASE ON WARM PAPER (#f2f2ee) */}
      <section
        className="relative w-full overflow-hidden py-24 text-black selection:bg-black selection:text-white"
        style={{ backgroundColor: "rgb(242, 242, 238)" }}
      >
        <div className="mx-auto max-w-6xl px-6 text-center md:px-12">
          <h2 className="font-eurostile-extended text-4xl font-bold uppercase tracking-[0.1em] sm:text-5xl">
            Product
          </h2>
          <p className="mt-3 text-base text-black/65">Made for everyone who wants to create.</p>

          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
            {["/cinema/subway.jpg", "/cinema/portrait.jpg", "/cinema/mask.jpg", "/cinema/rider.jpg"].map(
              (src, i) => (
                <div key={src} className="relative aspect-[4/3] overflow-hidden border border-black/20">
                  <img
                    src={src}
                    alt={`Showcase ${i + 1}`}
                    className="h-full w-full object-cover grayscale contrast-125 transition duration-500 hover:grayscale-0"
                  />
                </div>
              ),
            )}
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/download"
              className="font-eurostile inline-flex h-11 items-center justify-center border border-black bg-black px-7 text-xs font-bold uppercase tracking-[0.2em] text-white transition hover:bg-neutral-800"
            >
              Tải Erlang Shen Desktop
            </Link>
            <Link
              href="/portal"
              className="font-eurostile inline-flex h-11 items-center justify-center border border-black bg-transparent px-7 text-xs font-bold uppercase tracking-[0.2em] text-black transition hover:bg-black hover:text-white"
            >
              Mở Studio Portal
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

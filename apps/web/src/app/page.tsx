"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PrismLogo3D } from "@/components/PrismLogo3D";
import { HalftoneTransition } from "@/components/HalftoneTransition";
import { CinemaFrame } from "@/components/CinemaFrame";
import { useLang } from "@/lib/i18n";

gsap.registerPlugin(ScrollTrigger);

const CAPABILITIES = [
  {
    eyebrowVi: "AI chọn những khung hình giàu ý nghĩa nhất",
    eyebrowEn: "AI selects the frames that carry meaning",
    titleVi: "THIẾT KẾ CẢNH",
    titleEn: "DESIGN",
    descVi: "và ghép hình ảnh ăn khớp với mạch truyện của bạn.",
    descEn: "and matches visuals to your story.",
    img: "/cinema/truman.jpg",
    thumb: "/cinema/her.jpg",
  },
  {
    eyebrowVi: "Kiểm soát timeline chính xác từng khung hình",
    eyebrowEn: "Frame-accurate timeline control",
    titleVi: "DỰNG VIDEO",
    titleEn: "EDIT VIDEO",
    descVi: "Chỉnh kịch bản, thay thế phân cảnh và tinh chỉnh từng điểm cắt trước khi xuất.",
    descEn: "Refine scripts, replace scenes, and fine-tune every cut before export.",
    img: "/cinema/lostintranslation.jpg",
    thumb: "/cinema/goodwillhunting.jpg",
  },
  {
    eyebrowVi: "Preset đạo diễn linh hoạt",
    eyebrowEn: "Director-level prompt presets",
    titleVi: "NỘI DUNG SÁNG TẠO",
    titleEn: "CREATIVE CONTENT",
    descVi: "Định hình lời bình bằng chỉ dẫn AI tùy chỉnh theo tông giọng, nhịp độ và thời lượng.",
    descEn: "Shape your narration with custom AI instructions, tone, humor, and length.",
    img: "/cinema/pastlives.jpg",
    thumb: "/cinema/eternalsunshine.jpg",
  },
  {
    eyebrowVi: "FFmpeg cục bộ + giọng đọc Vbee neural",
    eyebrowEn: "Local FFmpeg + Vbee neural voice",
    titleVi: "HIỆN THỰC Ý TƯỞNG",
    titleEn: "IDEA REALIZATION",
    descVi: "Biến thước phim gốc thành video kể chuyện có lồng tiếng, sẵn sàng xuất MP4.",
    descEn: "Turn source footage into narrated story videos, ready to export as MP4.",
    img: "/cinema/fordvferrari.jpg",
    thumb: "/cinema/moonlight.jpg",
  },
];

const WORKFLOW_STEPS = [
  {
    num: "01",
    titleVi: "NẠP VIDEO CỤC BỘ",
    titleEn: "LOCAL INGESTION",
    descVi: "Erlang Shen chạy trực tiếp trên máy của bạn: đọc video tốc độ cao, phát hiện chuyển cảnh và lập chỉ mục lời thoại trước khi cắt.",
    descEn: "Erlang Shen runs local-first on your machine: high-speed video ingestion, shot detection, and local speech indexing before anything is cut.",
    img: "/cinema/socialnetwork.jpg",
  },
  {
    num: "02",
    titleVi: "SINH KỊCH BẢN",
    titleEn: "SCRIPT GENERATION",
    descVi: "Mỗi phân cảnh đều mang một câu chuyện. ERLANG SHEN chuyển lời thoại và bối cảnh thành lời bình cuốn hút theo đúng ý đồ đạo diễn.",
    descEn: "Every scene holds a story. ERLANG SHEN transforms dialogue and context into engaging narration, shaped around your creative vision.",
    img: "/cinema/fightclub.jpg",
  },
  {
    num: "03",
    titleVi: "PHÂN TÁCH CẢNH",
    titleEn: "SCENE BREAKDOWN",
    descVi: "Tìm ra những khoảnh khắc đắt giá. AI phân tích từng cảnh và ghép đúng hình ảnh với từng nhịp kể.",
    descEn: "Find the moments that matter. AI analyzes each scene and matches key visuals to the story with frame-accurate cuts.",
    img: "/cinema/mask.jpg",
  },
  {
    num: "04",
    titleVi: "TẠO GIỌNG ĐỌC",
    titleEn: "VOICE GEN",
    descVi: "Biến kịch bản thành giọng đọc tự nhiên. Chọn giọng Vbee hoặc Edge-TTS, chỉnh tốc độ và căn khớp với từng phân cảnh.",
    descEn: "Turn your script into natural-sounding narration. Choose your Vbee voice, adjust the pace, and align narration with every scene.",
    img: "/cinema/beforemidnight.jpg",
  },
  {
    num: "05",
    titleVi: "DỰNG & XUẤT PHIM",
    titleEn: "VIDEO EDIT",
    descVi: "Tinh chỉnh từng cảnh, sắp xếp lại clip và trộn âm trước khi xuất MP4 hoàn chỉnh bằng FFmpeg cục bộ.",
    descEn: "Fine-tune every scene. Rearrange clips, adjust cuts, and bring your story together before exporting the final MP4 with local FFmpeg.",
    img: "/cinema/cinemaparadiso.jpg",
  },
];

function GrainOverlay() {
  return (
    <>
      <div aria-hidden="true" className="cinema-still-grain pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="cinema-still-dither pointer-events-none absolute inset-0" />
      {/* Anamorphic lens vignette so stills melt seamlessly into pure black */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(0,0,0,0) 48%, rgba(0,0,0,0.45) 85%, rgba(0,0,0,0.78) 100%)",
        }}
      />
    </>
  );
}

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
  const { t } = useLang();
  const stageRef = useRef<HTMLDivElement>(null);
  const collageLayerRef = useRef<HTMLDivElement>(null);
  const brandLayerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [scrollProgress, setScrollProgress] = useState(0);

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
    if (!stageRef.current || !collageLayerRef.current || !brandLayerRef.current) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const ctx = gsap.context(() => {
      // Cinematic 35mm Hero Opening Sequence (design-atlas: choreograph + cinematic-ui-ux)
      // Lead -> Support -> Surrounding Stills (non-uniform shrinking stagger) -> Decoration
      if (!prefersReduced) {
        const intro = gsap.timeline({ defaults: { ease: "power3.out" } });

        // Beat 0 (0.00s): 1px architectural hairlines draw across the dark canvas
        intro.from(
          ".hero-line-v",
          {
            scaleY: 0,
            transformOrigin: "top center",
            duration: 0.78,
            stagger: 0.08,
            ease: "power3.inOut",
            clearProps: "transform",
          },
          0,
        );
        intro.from(
          ".hero-line-h",
          {
            scaleX: 0,
            transformOrigin: "left center",
            duration: 0.78,
            stagger: 0.07,
            ease: "power3.inOut",
            clearProps: "transform",
          },
          0.04,
        );

        // Beat 1 (0.14s): Lead centerpiece opens via 35mm film-gate shutter curtain
        intro.fromTo(
          ".hero-centerpiece",
          {
            clipPath: "inset(100% 0% 0% 0%)",
            scale: 1.05,
            opacity: 0.6,
          },
          {
            clipPath: "inset(0% 0% 0% 0%)",
            scale: 1,
            opacity: 1,
            duration: 0.88,
            ease: "power4.out",
            clearProps: "clipPath,transform,opacity",
          },
          0.14,
        );

        // Beat 1b (0.52s): Neon color-eye window ignites right inside the 4 drawn grid lines
        intro.fromTo(
          ".hero-eye-color",
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.55,
            ease: "power2.out",
            clearProps: "opacity",
          },
          0.52,
        );

        // Beat 2 (0.24s): Masked typographic rise for CREATIVE / FILM FOR YOU
        intro.fromTo(
          ".hero-title-word",
          {
            y: 28,
            opacity: 0,
            clipPath: "inset(0% 0% 100% 0%)",
          },
          {
            y: 0,
            opacity: 1,
            clipPath: "inset(0% 0% 0% 0%)",
            duration: 0.72,
            stagger: { amount: 0.18, ease: "power2.out" },
            ease: "power4.out",
            clearProps: "clipPath,transform,opacity",
          },
          0.24,
        );

        // Beat 3 (0.34s): Surrounding classic stills illuminate in a non-uniform organic wave
        intro.fromTo(
          ".hero-still",
          {
            clipPath: "inset(0% 0% 100% 0%)",
            scale: 1.05,
            opacity: 0.4,
          },
          {
            clipPath: "inset(0% 0% 0% 0%)",
            scale: 1,
            opacity: 1,
            duration: 0.74,
            stagger: { amount: 0.34, ease: "power2.out" },
            ease: "power3.out",
            clearProps: "clipPath,transform,opacity",
          },
          0.34,
        );

        // Beat 4 (0.62s): Quiet fade-only for editorial quote (zero movement)
        intro.fromTo(
          ".hero-quote",
          { opacity: 0 },
          { opacity: 1, duration: 0.6, ease: "power2.out", clearProps: "opacity" },
          0.62,
        );
      }

      // Scroll-scrubbed transition from Hero Collage -> Brand Intro (ERLANG SHEN + 3D Prism)
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: stageRef.current,
          start: "top top",
          end: "+=140%",
          scrub: 0.7,
          pin: true,
          anticipatePin: 1,
          onUpdate: (self) => setScrollProgress(self.progress),
        },
      });

      // Multi-layer 2.5D dolly parallax across collage stills during scroll
      tl.to(".parallax-near", { y: -54, duration: 0.48, ease: "none" }, 0)
        .to(".parallax-mid", { y: -28, duration: 0.48, ease: "none" }, 0)
        .to(".parallax-far", { y: -12, duration: 0.48, ease: "none" }, 0)
        .to(
          collageLayerRef.current,
          {
            opacity: 0,
            scale: 0.95,
            duration: 0.45,
            ease: "power2.inOut",
          },
          0.08,
        )
        .fromTo(
          brandLayerRef.current,
          {
            opacity: 0,
            y: 32,
            scale: 0.98,
          },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.5,
            ease: "power2.out",
          },
          0.35,
        );
    }, stageRef);

    return () => ctx.revert();
  }, []);

  return (
    <div className="w-full bg-black text-white">
      <Suspense fallback={null}>
        <DesktopFlowRedirector />
      </Suspense>

      {/* PINNED SCROLL-DRIVEN STAGE: HERO COLLAGE -> ERLANG SHEN 3D PRISM BRAND INTRO */}
      <section ref={stageRef} className="relative h-screen w-full overflow-hidden bg-black">
        {/* LAYER A: EDITORIAL MONOCHROME HERO COLLAGE */}
        <div
          ref={collageLayerRef}
          className="absolute inset-0 flex h-full w-full items-center justify-center pt-16 lg:pt-0"
        >
          {/* Mobile Layout */}
          <div className="font-eurostile flex w-full flex-col gap-5 px-6 pb-10 pt-6 text-white lg:hidden">
            <div className="relative aspect-[2.3/1] w-full overflow-hidden">
              <img
                src="/cinema/subway.jpg"
                alt="Film scene"
                className="h-full w-full object-cover grayscale contrast-[1.35] brightness-90"
              />
              <GrainOverlay />
            </div>
            <div>
              <p className="text-right text-base text-white/80">with AI</p>
              <h1 className="text-5xl font-normal uppercase leading-none tracking-wide">CREATIVE</h1>
              <p className="mt-2 text-2xl uppercase leading-none tracking-[0.08em] text-white/95">FILM FOR YOU</p>
            </div>
            <div className="relative aspect-[16/9] w-full overflow-hidden">
              <img
                src="/cinema/mask.jpg"
                alt="Film scene"
                className="h-full w-full object-cover grayscale contrast-[1.35] brightness-90"
              />
              <GrainOverlay />
            </div>
            <p className="text-sm leading-relaxed text-white/70">
              {t(
                "Mọi thước phim đều đã chứa câu chuyện của nó. ERLANG SHEN tìm ra, viết kịch bản và cất lên giọng kể.",
                "Every film already holds its story. ERLANG SHEN finds it, scripts it and gives it a voice.",
              )}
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
            {/* Architectural 1px White Hairline Rules — forming exact color-eye focus rectangle (744..884, 470..594) */}
            <div
              aria-hidden="true"
              className="hero-line-v pointer-events-none absolute bg-white/35"
              style={{ left: 100, top: 0, width: 1, height: 270 }}
            />
            {/* Right vertical border of eye focus box: drops along Casablanca right edge down nose bridge (x=884) */}
            <div
              aria-hidden="true"
              className="hero-line-v pointer-events-none absolute z-30 bg-white/60"
              style={{ left: 884, top: 33, width: 1, height: 799 }}
            />
            {/* Left vertical border of eye focus box (x=744) */}
            <div
              aria-hidden="true"
              className="hero-line-v pointer-events-none absolute z-30 bg-white/60"
              style={{ left: 744, top: 470, width: 1, height: 342 }}
            />
            {/* Top horizontal border of eye focus box (y=470, aligns with Blade Runner top & spans right) */}
            <div
              aria-hidden="true"
              className="hero-line-h pointer-events-none absolute z-30 bg-white/60"
              style={{ left: 206, top: 470, width: 1800, height: 1 }}
            />
            {/* Bottom horizontal border of eye focus box (y=594, aligns with Blade Runner bottom & Citizen Kane top, locks at x=884) */}
            <div
              aria-hidden="true"
              className="hero-line-h pointer-events-none absolute z-30 bg-white/60"
              style={{ left: -400, top: 594, width: 1285, height: 1 }}
            />
            <div
              aria-hidden="true"
              className="hero-line-h pointer-events-none absolute z-20 bg-white/35"
              style={{ left: -400, top: 742, width: 606, height: 1 }}
            />

            {/* Top-left La La Land (2016) 35mm Anamorphic Twilight */}
            <div
              className="hero-still parallax-far absolute"
              style={{ left: 100, top: 90, width: 440, height: 172 }}
            >
              <CinemaFrame src="/cinema/lalaland.jpg" alt="La La Land 35mm anamorphic" stock="35MM · LA LA LAND" timecode="00:26:14:08" />
            </div>

            {/* Hero Typography */}
            <div
              className="hero-title-word parallax-mid absolute z-20 font-eurostile text-right text-[18px] font-normal text-white/80"
              style={{ left: 100, top: 290, width: 440 }}
            >
              with AI
            </div>
            <h1
              className="hero-title-word parallax-mid absolute z-20 font-eurostile text-[92px] font-normal uppercase leading-none tracking-wide text-white"
              style={{ left: 100, top: 313 }}
            >
              CREATIVE
            </h1>
            <h2
              className="hero-title-word parallax-mid absolute z-20 font-eurostile text-[36px] font-normal uppercase leading-none tracking-[0.08em] text-white/95"
              style={{ left: 100, top: 416 }}
            >
              FILM FOR YOU
            </h2>

            {/* Mid-left Blade Runner (1982) Tears in Rain */}
            <div
              className="hero-still parallax-near absolute"
              style={{ left: 206, top: 468, width: 334, height: 126 }}
            >
              <CinemaFrame
                src="/cinema/bladerunner.jpg"
                alt="Blade Runner 35mm still"
                stock="35MM · BLADE RUNNER"
                timecode="01:49:12:09"
                imgClassName="object-[center_22%]"
              />
            </div>

            {/* Bottom-left The Matrix (1999) — Infinite White Construct */}
            <div
              className="hero-still parallax-mid absolute"
              style={{ left: 99, top: 594, width: 107, height: 148 }}
            >
              <CinemaFrame
                src="/cinema/matrix.jpg"
                alt="The Matrix 1999 infinite construct"
                stock="35MM · THE MATRIX"
                timecode="01:44:12:08"
                imgClassName="object-center"
              />
            </div>

            {/* Left Quote */}
            <div
              className="hero-quote parallax-far absolute z-20 text-right font-grotesk text-xs leading-relaxed text-white/60"
              style={{ left: 280, top: 670, width: 260 }}
            >
              {t("Mọi thước phim đều đã chứa câu chuyện của nó.", "Every film already holds its story.")}
            </div>

            {/* Center-top Vertical The Batman (2022) — Rooftop Rain Overlooking Gotham */}
            <div
              className="hero-still parallax-near absolute"
              style={{ left: 630, top: 33, width: 254, height: 373 }}
            >
              <CinemaFrame
                src="/cinema/thebatman_hero.jpg"
                alt="The Batman 2022 rooftop rain overlooking Gotham"
                stock="35MM · THE BATMAN"
                timecode="00:34:12:08"
                imgClassName="object-[36%_center]"
              />
            </div>

            {/* Top-right Wide The Prestige (2006) — Tesla Field of Glowing Bulbs in Mist + Embedded Quote */}
            <div
              className="hero-still parallax-far absolute"
              style={{ left: 941, top: 90, width: 593, height: 316 }}
            >
              <CinemaFrame
                src="/cinema/prestige.jpg"
                alt="The Prestige 35mm glowing bulbs field"
                stock="35MM · THE PRESTIGE"
                timecode="01:12:44:08"
                imgClassName="object-center"
              >
                <div
                  className="hero-quote absolute z-20 font-grotesk text-xs leading-relaxed text-white/85 drop-shadow"
                  style={{ left: 24, bottom: 24, width: 260 }}
                >
                  {t(
                    "ERLANG SHEN tìm ra câu chuyện, viết kịch bản và cất lên giọng kể.",
                    "ERLANG SHEN finds it, scripts it and gives it a voice.",
                  )}
                </div>
              </CinemaFrame>
            </div>

            {/* Bottom-center Blade Runner 2049 (2017) — Joi Hologram B&W with pixel-aligned neon color-eye window (744..884, 470..594) */}
            <div
              className="hero-centerpiece parallax-mid absolute"
              style={{ left: 584, top: 453, width: 693, height: 337 }}
            >
              <CinemaFrame
                src="/cinema/blade2049_joi.jpg"
                alt="Blade Runner 2049 Joi Hologram"
                stock="35MM · BLADE RUNNER 2049"
                timecode="02:04:18:12"
                imgClassName="object-[center_35%] !contrast-[1.16] !brightness-[0.98]"
              >
                {/* Exact pixel-aligned neon magenta/cyan eye window clipped inside the 4 white grid lines (x:160..300, y:17..141 — clears lips cleanly) */}
                <img
                  src="/cinema/blade2049_joi.jpg"
                  alt=""
                  aria-hidden="true"
                  className="hero-eye-color pointer-events-none absolute inset-0 z-10 h-full w-full object-cover object-[center_35%] contrast-[1.12] saturate-[1.28] brightness-[1.06] transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  style={{ clipPath: "inset(17px 393px 196px 160px)" }}
                />
              </CinemaFrame>
            </div>

            {/* Bottom-right Gravity (2013) — Circular Airlock Loop */}
            <div
              className="hero-still parallax-near absolute"
              style={{ left: 1320, top: 518, width: 214, height: 268 }}
            >
              <CinemaFrame
                src="/cinema/gravity.jpg"
                alt="Gravity 2013 circular airlock"
                stock="65MM · GRAVITY"
                timecode="00:52:14:17"
                imgClassName="object-center"
              />
            </div>
          </div>
        </div>

        {/* LAYER B: SCROLL-REVEALED BRAND INTRO WITH 3D TWIN-PRISM LOGO & HAIRLINE CROSSHAIR */}
        <div
          ref={brandLayerRef}
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center opacity-0"
        >
          {/* Architectural center vertical & horizontal crosshair aligned dead-center */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 top-[34%] hidden w-px bg-white/25 lg:block"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 hidden h-px bg-white/25 lg:block"
          />

          <div className="mx-auto grid w-full max-w-7xl items-center gap-8 px-6 md:px-12 lg:grid-cols-12">
            <div className="space-y-8 lg:col-span-6">
              <h2 className="font-eurostile-extended text-4xl font-normal uppercase tracking-[0.06em] text-white sm:text-6xl xl:text-[68px]">
                ERLANG SHEN
              </h2>
              <p className="max-w-md pt-4 text-sm leading-relaxed text-white/75 sm:text-base">
                {t(
                  "Biến video nguồn thành những bản tóm tắt cuốn hút với kịch bản AI, tách cảnh tự động và giọng đọc tự nhiên — tất cả trong một nơi.",
                  "Turn source videos into compelling summaries with AI-powered scripting, scene selection, and voiceover generation — all in one place.",
                )}
              </p>
            </div>

            <div className="relative mx-auto h-[320px] w-[320px] sm:h-[400px] sm:w-[400px] lg:col-span-6 lg:h-[510px] lg:w-[510px]">
              <PrismLogo3D scrollProgress={scrollProgress} />
            </div>
          </div>
        </div>
      </section>

      {/* BOLD PRINT HALFTONE TRANSITION: BLACK -> WARM PAPER */}
      <HalftoneTransition direction="dark-to-light" />

      {/* SECTION 2: CINEMATIC VINTAGE 35MM ARCHIVAL TITLE CARD (#eae6dc) */}
      <section
        className="relative w-full overflow-hidden py-20 text-black selection:bg-black selection:text-white"
        style={{ backgroundColor: "#eae6dc" }}
      >
        {/* Warm vintage paper radial vignette + ultra-fine archival paper texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(234,230,220,0) 45%, rgba(168,160,144,0.26) 100%)",
          }}
        />
        <div aria-hidden="true" className="film-grain-light pointer-events-none absolute inset-0 opacity-55 mix-blend-multiply" />

        <div className="relative z-20 mx-auto max-w-6xl px-6 md:px-12">
          {/* Top archival registration bar */}
          <div className="flex items-center justify-between border-y border-black/30 py-2.5 font-mono-tech text-[10.5px] uppercase tracking-[0.22em] text-black/60">
            <span>35MM ARCHIVAL · REEL 02</span>
            <span className="hidden sm:inline">LOCAL-FIRST CINEMA ENGINE</span>
            <span>24 FPS · 2.39:1</span>
          </div>

          {/* Main editorial statement + vintage 3-frame 35mm contact strip */}
          <div className="grid items-center gap-10 border-b border-black/30 py-14 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <p className="font-eurostile text-xs uppercase tracking-[0.24em] text-black/55">
                {t("CÙNG ERLANG SHEN", "WITH ERLANG SHEN")}
              </p>
              <h2 className="font-eurostile-extended text-3xl font-bold uppercase leading-[1.12] tracking-[0.04em] text-black sm:text-5xl">
                {t("Bạn có thể làm gì với một thước phim?", "What can you do with raw footage?")}
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-black/70 sm:text-base">
                {t(
                  "Từ khung hình thô trên ổ cứng đến kịch bản cô đọng, giọng đọc truyền cảm và bản dựng MP4 hoàn chỉnh — tất cả vận hành như một phòng dựng phim nhựa cổ điển được tăng tốc bằng AI.",
                  "From raw footage on local NVMe to crisp narration, neural voiceover, and finished MP4 cuts — built like a vintage cutting room accelerated by AI.",
                )}
              </p>
            </div>

            {/* Vintage 35mm 3-frame contact strip */}
            <div className="border border-black/35 bg-[#121110] p-3 text-white lg:col-span-5">
              {/* Top film sprocket ticks */}
              <div className="mb-2 flex justify-between px-1 opacity-55">
                {Array.from({ length: 12 }).map((_, i) => (
                  <span key={i} className="h-1.5 w-2.5 bg-[#eae6dc]" />
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { src: "/cinema/watch.jpg", code: "24A" },
                  { src: "/cinema/train.jpg", code: "25A" },
                  { src: "/cinema/lighthouse.jpg", code: "26A" },
                ].map((frame) => (
                  <div key={frame.code} className="group relative aspect-[4/5] overflow-hidden bg-black">
                    <img
                      src={frame.src}
                      alt={`Archival frame ${frame.code}`}
                      className="h-full w-full object-cover grayscale contrast-[1.3] brightness-90 transition-all duration-500 group-hover:scale-[1.04] group-hover:grayscale-[35%]"
                    />
                    <span className="absolute bottom-1 right-1.5 font-mono-tech text-[9px] text-white/75">
                      {frame.code}
                    </span>
                  </div>
                ))}
              </div>

              {/* Bottom film sprocket ticks */}
              <div className="mt-2 flex justify-between px-1 opacity-55">
                {Array.from({ length: 12 }).map((_, i) => (
                  <span key={i} className="h-1.5 w-2.5 bg-[#eae6dc]" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BOLD PRINT HALFTONE TRANSITION: WARM PAPER -> BLACK */}
      <HalftoneTransition direction="light-to-dark" />

      {/* SECTION 2.5: 4-BLOCK EDITORIAL CAPABILITIES GRID ON PURE BLACK */}
      <section className="relative w-full overflow-hidden bg-black py-24 text-white">
        <div aria-hidden="true" className="film-grain-dark pointer-events-none absolute inset-0 opacity-65" />
        <div className="relative mx-auto max-w-6xl px-6 md:px-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 top-0 hidden w-px bg-white/25 md:block"
          />

          <div className="space-y-16">
            {CAPABILITIES.map((cap, idx) => {
              const flip = idx % 2 === 1;
              const capTitle = t(cap.titleVi, cap.titleEn);
              return (
                <div
                  key={cap.titleEn}
                  className="relative grid items-center gap-8 border-t border-white/20 pt-10 md:grid-cols-2 md:gap-14"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-[3px] left-1/2 hidden size-[6px] -translate-x-1/2 bg-white md:block"
                  />

                  <div className={flip ? "md:order-2" : "md:text-right"}>
                    <p className="text-xs leading-relaxed text-white/65">{t(cap.eyebrowVi, cap.eyebrowEn)}</p>
                    <h3 className="mt-3 font-eurostile text-3xl font-normal uppercase tracking-[0.08em] text-white">
                      {capTitle}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-white/70">{t(cap.descVi, cap.descEn)}</p>
                  </div>

                  <div className={`grid grid-cols-12 gap-3 ${flip ? "md:order-1" : ""}`}>
                    <div className="group relative col-span-8 aspect-[16/10] overflow-hidden border border-white/15 bg-black">
                      <img
                        src={cap.img}
                        alt={capTitle}
                        className="h-full w-full object-cover grayscale contrast-[1.15] brightness-[1.02] transition-all duration-700 group-hover:scale-[1.03] group-hover:grayscale-[35%] group-hover:saturate-[0.85]"
                      />
                      <GrainOverlay />
                    </div>
                    <div className="group relative col-span-4 aspect-[4/5] self-end overflow-hidden border border-white/15 bg-black">
                      <img
                        src={cap.thumb}
                        alt={`${capTitle} detail`}
                        className="h-full w-full object-cover grayscale contrast-[1.15] brightness-[1.02] transition-all duration-700 group-hover:scale-[1.03] group-hover:grayscale-[35%] group-hover:saturate-[0.85]"
                      />
                      <GrainOverlay />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 3: 5-STAGE ARCHITECTURAL PIPELINE ON PURE BLACK */}
      <section id="workflow" className="relative w-full overflow-hidden border-t border-white/15 bg-black py-24 text-white">
        <div aria-hidden="true" className="film-grain-dark pointer-events-none absolute inset-0 opacity-70" />
        <div className="relative mx-auto max-w-6xl px-6 md:px-12">
          <div className="mb-16 text-center">
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.28em] text-[#10b981]">
              {t("QUY TRÌNH DỰNG PHIM", "WORK FLOW")}
            </p>
            <h2 className="mt-3 font-eurostile-extended text-2xl font-bold uppercase tracking-[0.08em] sm:text-4xl">
              {t("Từ khung hình đầu đến bản dựng cuối", "From First Frame to Final Cut")}
            </h2>
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 top-28 hidden w-px bg-white/30 md:block"
          />

          <div className="space-y-24">
            {WORKFLOW_STEPS.map((step, idx) => {
              const isRight = idx % 2 === 1;
              const stepTitle = t(step.titleVi, step.titleEn);
              return (
                <div key={step.num} className="relative grid items-center gap-8 md:grid-cols-2 md:gap-16">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-1/2 hidden size-[7px] -translate-x-1/2 -translate-y-1/2 bg-white md:block"
                  />

                  <div className={isRight ? "md:order-2" : "md:text-right"}>
                    <span className="font-mono-tech text-xs tracking-[0.25em] text-white/55">{step.num}</span>
                    <h3 className="mt-2 font-eurostile-extended text-2xl font-normal uppercase tracking-[0.08em] text-white">
                      {stepTitle}
                    </h3>
                    <p className="mt-4 text-sm leading-relaxed text-white/65">{t(step.descVi, step.descEn)}</p>
                  </div>

                  <div className={isRight ? "md:order-1" : ""}>
                    <div className="group relative aspect-[16/9] w-full overflow-hidden border border-white/20 bg-neutral-950">
                      <img
                        src={step.img}
                        alt={stepTitle}
                        className="h-full w-full object-cover grayscale contrast-[1.15] brightness-[1.02] transition-all duration-700 group-hover:scale-[1.02] group-hover:grayscale-[35%] group-hover:saturate-[0.85] group-hover:brightness-[1.06]"
                      />
                      <GrainOverlay />
                      <div aria-hidden="true" className="cinema-scanlines pointer-events-none absolute inset-0 opacity-35" />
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
        <div aria-hidden="true" className="paper-grid pointer-events-none absolute inset-0" />
        <div aria-hidden="true" className="film-grain-light pointer-events-none absolute inset-0 mix-blend-multiply" />
        <div className="relative z-10 mx-auto max-w-6xl px-6 text-center md:px-12">
          <h2 className="font-eurostile-extended text-4xl font-bold uppercase tracking-[0.1em] sm:text-5xl">
            {t("Sản phẩm", "Product")}
          </h2>
          <p className="mt-3 text-base text-black/65">
            {t("Dành cho mọi nhà sáng tạo muốn kể câu chuyện của riêng mình.", "Made for everyone who wants to create.")}
          </p>

          <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4">
            {["/cinema/waltermitty.jpg", "/cinema/interstellar.jpg", "/cinema/onceuponamerica.jpg", "/cinema/callmeby.jpg"].map((src, i) => (
              <div key={src} className="group relative aspect-[4/3] overflow-hidden border border-black/25 bg-black">
                <img
                  src={src}
                  alt={`Showcase ${i + 1}`}
                  className="h-full w-full object-cover grayscale contrast-[1.15] brightness-[1.02] transition-all duration-700 group-hover:scale-[1.03] group-hover:grayscale-[35%] group-hover:saturate-[0.85]"
                />
                <GrainOverlay />
              </div>
            ))}
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/download"
              className="inline-flex h-11 items-center justify-center border border-black bg-black px-7 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-white transition hover:bg-neutral-800"
            >
              {t("Tải Erlang Shen Desktop", "Download Desktop Studio")}
            </Link>
            <Link
              href="/portal"
              className="inline-flex h-11 items-center justify-center border border-black bg-transparent px-7 font-eurostile text-xs font-bold uppercase tracking-[0.2em] text-black transition hover:bg-black hover:text-white"
            >
              {t("Mở Cổng Studio", "Open Studio Portal")}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

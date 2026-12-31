"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

interface PrismLogo3DProps {
  scrollProgress?: number;
}

/**
 * Exact coordinate mapping:
 * Emblem SVG viewBox is 200x220 centered at (100, 110).
 * We map 100 SVG units -> 1.00 Three.js world unit inside a 3.40 x 3.40 plane.
 * Exact mathematical vertices in world space (0px drift):
 *   - Spear tips:           (0, ±1.00)        -> SVG (100, 10) / (100, 210) -> H = 200u
 *   - Crescent outer x:     (±0.69, 0)        -> SVG (31, 110) / (169, 110) -> W = 138u
 *   - Crescent horn tips:   (±0.35, ±0.66)    -> SVG (65, 44) / (135, 176)
 *   - Blade inner notch:    (±0.23, ±0.13)    -> SVG (77, 97) / (123, 123)
 *   - Eye outer shoulders:  (±0.205, 0)       -> SVG (79.5, 110) / (120.5, 110)
 *   - Eye almond apex:      (0, ±0.41)        -> SVG (100, 69) / (100, 151)
 *   - Iris aperture ring:   r = 0.135 / 0.090 -> Ø = 27u / 18u
 */
const PLANE_WORLD_SIZE = 3.4;

const EMBLEM_PATHS: Array<{ d: string; rule: CanvasFillRule }> = [
  // Left crescent halberd blade
  {
    d: "M 65 44 C 20 72, 20 148, 65 176 C 57 151, 61 134, 77 123 L 77 97 C 61 86, 57 69, 65 44 Z",
    rule: "nonzero",
  },
  // Right crescent halberd blade
  {
    d: "M 135 44 C 180 72, 180 148, 135 176 C 143 151, 139 134, 123 123 L 123 97 C 139 86, 143 69, 135 44 Z",
    rule: "nonzero",
  },
  // Central vertical spear needle + almond optical aperture cutout
  {
    d: "M 100 10 L 106.5 58 C 115.5 74, 120.5 92, 120.5 110 C 120.5 128, 115.5 146, 106.5 162 L 100 210 L 93.5 162 C 84.5 146, 79.5 128, 79.5 110 C 79.5 92, 84.5 74, 93.5 58 Z M 100 69 C 110.5 82.5, 113.5 96, 113.5 110 C 113.5 124, 110.5 137.5, 100 151 C 89.5 137.5, 86.5 124, 86.5 110 C 86.5 96, 89.5 82.5, 100 69 Z",
    rule: "evenodd",
  },
  // Inner optical lens ring (Third Eye / aperture iris)
  {
    d: "M 100 96.5 A 13.5 13.5 0 1 0 100 123.5 A 13.5 13.5 0 1 0 100 96.5 Z M 100 101 A 9 9 0 1 1 100 119 A 9 9 0 1 1 100 101 Z",
    rule: "evenodd",
  },
];

function createReliefTextures(): { maskTex: THREE.CanvasTexture; heightTex: THREE.CanvasTexture } {
  const size = 1024;
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = size;
  maskCanvas.height = size;
  const mctx = maskCanvas.getContext("2d");

  if (mctx) {
    mctx.clearRect(0, 0, size, size);
    mctx.save();
    const pxPerSvgUnit = size / (PLANE_WORLD_SIZE * 100);
    mctx.translate(size / 2, size / 2);
    mctx.scale(pxPerSvgUnit, pxPerSvgUnit);
    mctx.translate(-100, -110);
    mctx.fillStyle = "#ffffff";
    for (const p of EMBLEM_PATHS) {
      mctx.fill(new Path2D(p.d), p.rule);
    }
    mctx.restore();
  }

  // Multi-radius blurred heightfield so fragment shader computes sculpted bevel normals
  const heightCanvas = document.createElement("canvas");
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hctx = heightCanvas.getContext("2d");
  if (hctx) {
    hctx.fillStyle = "#000000";
    hctx.fillRect(0, 0, size, size);
    hctx.filter = "blur(5px)";
    hctx.drawImage(maskCanvas, 0, 0);
    hctx.globalAlpha = 0.58;
    hctx.filter = "blur(14px)";
    hctx.drawImage(maskCanvas, 0, 0);
    hctx.globalAlpha = 1.0;
    hctx.filter = "none";
  }

  const maskTex = new THREE.CanvasTexture(maskCanvas);
  maskTex.colorSpace = THREE.SRGBColorSpace;
  maskTex.minFilter = THREE.LinearMipmapLinearFilter;
  maskTex.magFilter = THREE.LinearFilter;
  maskTex.anisotropy = 4;
  maskTex.needsUpdate = true;

  const heightTex = new THREE.CanvasTexture(heightCanvas);
  heightTex.minFilter = THREE.LinearMipmapLinearFilter;
  heightTex.magFilter = THREE.LinearFilter;
  heightTex.needsUpdate = true;

  return { maskTex, heightTex };
}

/**
 * High-DPI 2048x2048 optical blueprint annotations mapped 1:1 to world space.
 * Displays authentic SVG construction coordinates, dimensions, and vertex callouts.
 */
function createBlueprintAnnotationsTexture(): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Map world (wx, wy) in [-PLANE_WORLD_SIZE/2, +PLANE_WORLD_SIZE/2] to canvas pixels
    const toPx = (wx: number, wy: number): [number, number] => [
      ((wx / PLANE_WORLD_SIZE) + 0.5) * size,
      (0.5 - (wy / PLANE_WORLD_SIZE)) * size,
    ];

    const drawLabel = (
      text: string,
      wx: number,
      wy: number,
      align: CanvasTextAlign = "left",
      baseline: CanvasTextBaseline = "middle",
      fontSize = 23,
      alpha = 0.92,
    ) => {
      const [px, py] = toPx(wx, wy);
      ctx.save();
      ctx.font = `500 ${fontSize}px "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.fillStyle = `rgba(240, 236, 226, ${alpha})`;
      ctx.textAlign = align;
      ctx.textBaseline = baseline;
      ctx.fillText(text, px, py);
      ctx.restore();
    };

    const drawVerticalLabel = (
      text: string,
      wx: number,
      wy: number,
      fontSize = 22,
      alpha = 0.88,
    ) => {
      const [px, py] = toPx(wx, wy);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-Math.PI / 2);
      ctx.font = `500 ${fontSize}px "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.fillStyle = `rgba(240, 236, 226, ${alpha})`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 0, 0);
      ctx.restore();
    };

    const drawDot = (wx: number, wy: number, r = 4.2, hollow = false) => {
      const [px, py] = toPx(wx, wy);
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      if (hollow) {
        ctx.strokeStyle = "rgba(240, 236, 226, 0.92)";
        ctx.lineWidth = 2.2;
        ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(240, 236, 226, 0.95)";
        ctx.fill();
      }
      ctx.restore();
    };

    // Overall width & height architectural dimension numbers (138u x 200u)
    drawLabel("138.0 U", 0, 1.24, "center", "bottom", 24, 0.92);
    drawVerticalLabel("200.0 U", -1.16, 0, 24, 0.90);

    // Top-right spear apex & crescent horn real coordinates
    drawLabel("Y +1.00 · APEX", 0.34, 1.07, "left", "bottom", 21, 0.88);
    drawLabel("P1 (0.35, 0.66)", 0.78, 0.79, "left", "bottom", 21, 0.92);
    drawDot(0.35, 0.66, 4.5, true);
    drawDot(0, 1.0, 4.2, false);

    // Right Vernier ruler coordinate readouts
    drawLabel("+1.00", 1.19, 1.0, "left", "middle", 19, 0.78);
    drawLabel("+0.66", 1.19, 0.66, "left", "middle", 19, 0.84);
    drawLabel("+0.41", 1.19, 0.41, "left", "middle", 18, 0.70);
    drawLabel("0.00", 1.19, 0.0, "left", "middle", 20, 0.95);
    drawLabel("-0.41", 1.19, -0.41, "left", "middle", 18, 0.70);
    drawLabel("-0.66", 1.19, -0.66, "left", "middle", 19, 0.84);
    drawLabel("-1.00", 1.19, -1.0, "left", "middle", 19, 0.78);

    // Bottom horizontal scale readouts
    drawLabel("-0.69", -0.69, -1.29, "center", "top", 19, 0.84);
    drawLabel("-0.35", -0.35, -1.29, "center", "top", 18, 0.72);
    drawLabel("0.00", 0.0, -1.29, "center", "top", 19, 0.92);
    drawLabel("+0.35", 0.35, -1.29, "center", "top", 18, 0.72);
    drawLabel("+0.69", 0.69, -1.29, "center", "top", 19, 0.84);

    // Technical leader callouts pointing directly to optical iris & crescent radius
    drawLabel("IRIS Ø 27", 0.76, -0.26, "left", "bottom", 21, 0.92);
    drawDot(0.135, 0.0, 4.0, true);

    drawLabel("BEZIER R69", -0.78, 0.56, "right", "bottom", 20, 0.82);
    drawDot(-0.69, 0.0, 4.2, true);
    drawDot(0.69, 0.0, 4.2, true);

    drawLabel("EYE 41×82", -0.78, -0.52, "right", "top", 20, 0.82);
    drawDot(-0.205, -0.41, 3.8, true);

    drawLabel("AXIS · 26.5°", -1.06, 1.14, "left", "bottom", 20, 0.78);
    drawLabel("Y -1.00", 0.24, -1.05, "left", "top", 20, 0.78);
    drawDot(0, -1.0, 4.2, false);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Push an open partial arc (degrees) — strictly localized to curve tangents,
 * NEVER forming full concentric rings.
 */
function pushOpenArc(
  pts: THREE.Vector3[],
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number,
  segments = 28,
) {
  for (let i = 0; i < segments; i++) {
    const a0 = ((startDeg + ((endDeg - startDeg) * i) / segments) * Math.PI) / 180;
    const a1 = ((startDeg + ((endDeg - startDeg) * (i + 1)) / segments) * Math.PI) / 180;
    pts.push(
      new THREE.Vector3(cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius, 0),
      new THREE.Vector3(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius, 0),
    );
  }
}

/** Push a micro crosshair '+' marker centered at (x, y) */
function pushCrossMarker(pts: THREE.Vector3[], x: number, y: number, half = 0.032) {
  pts.push(
    new THREE.Vector3(x - half, y, 0),
    new THREE.Vector3(x + half, y, 0),
    new THREE.Vector3(x, y - half, 0),
    new THREE.Vector3(x, y + half, 0),
  );
}

/** Push a 45° architectural tick mark at (x, y) */
function pushArchTick(pts: THREE.Vector3[], x: number, y: number, half = 0.032) {
  pts.push(
    new THREE.Vector3(x - half, y - half, 0),
    new THREE.Vector3(x + half, y + half, 0),
  );
}

const EMBLEM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vWorld;
  void main() {
    vUv = uv;
    vWorld = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * OPTION 8C — Eclipse Light Blade (Chiaroscuro Film Noir)
 * A narrow diagonal optical slit-beam slices dead through the Third Eye,
 * illuminating sculpted normal-mapped bevel relief, casting a soft dynamic shadow,
 * igniting a subtle Roger Deakins iris catchlight, and dissolving cleanly into #000.
 */
const EMBLEM_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec2 vWorld;

  uniform sampler2D uMask;
  uniform sampler2D uHeight;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uScroll;
  uniform float uSlitShift;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    float m = texture2D(uMask, vUv).a;

    // Smooth radial boundary fade so volumetric light never clips at plane edges
    float edgeFade = smoothstep(1.66, 0.96, length(vWorld));
    if (edgeFade < 0.002 && m < 0.01) discard;

    // Eclipse slit-beam axis (~26.5 deg diagonal slicing cleanly through the Third Eye)
    float slitCoord = vWorld.x * 0.895 - vWorld.y * 0.446 - uSlitShift;
    float slitDist = abs(slitCoord);

    float coreSlit = exp(-(slitDist * slitDist) / 0.068);
    float wideHalo = exp(-(slitDist * slitDist) / 0.38);
    float alongEnv = exp(-pow((vWorld.y * 0.895 + vWorld.x * 0.446) * 0.66, 2.0));

    // Dynamic directional light vector driven by slit position + pointer
    vec3 lightDir = normalize(vec3(0.42 + uMouse.x * 0.45, 0.36 - uMouse.y * 0.35, 0.62));

    // Sculpted bevel normal derived from blurred heightmap gradient
    float eps = 0.0025;
    float hL = texture2D(uHeight, vUv - vec2(eps, 0.0)).r;
    float hR = texture2D(uHeight, vUv + vec2(eps, 0.0)).r;
    float hD = texture2D(uHeight, vUv - vec2(0.0, eps)).r;
    float hU = texture2D(uHeight, vUv + vec2(0.0, eps)).r;
    vec3 N = normalize(vec3((hL - hR) * 4.4, (hD - hU) * 4.4, 1.0));

    float ndotl = max(0.0, dot(N, lightDir));
    vec3 H = normalize(lightDir + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(0.0, dot(N, H)), 30.0);

    // Dynamic soft shadow offset opposite the directional light vector
    vec2 shadowUv = clamp(vUv - lightDir.xy * 0.022, 0.0, 1.0);
    float castShadow = texture2D(uHeight, shadowUv).r * 0.82;

    // Atmospheric volumetric slit glow behind emblem (zero box edges)
    float bgLum = (coreSlit * 0.115 + wideHalo * 0.062) * alongEnv * edgeFade * (1.0 - castShadow);

    // Chiaroscuro emblem surface
    float slitLit = (coreSlit * 0.94 + wideHalo * 0.28) * (0.50 + 0.62 * ndotl);
    float bevelSpark = spec * (0.32 + 0.95 * wideHalo);
    float whisperRim = (1.0 - N.z) * (0.14 + 0.42 * wideHalo);
    float fgLum = min(1.0, 0.028 + slitLit + bevelSpark + whisperRim);

    // Roger Deakins iris catchlight on the upper-right rim of the inner optical ring
    vec2 catchPos = vec2(0.092, 0.092);
    float catchDist = length(vWorld - catchPos);
    float eyeGlow = exp(-(catchDist * catchDist) / 0.0014) * (0.48 + 0.52 * coreSlit);

    float lum = mix(bgLum, fgLum, m) + eyeGlow * (0.35 + 0.65 * m);

    // Ultra-fine 35mm silver-gelatin archival grain at 24fps
    float grain = (hash(vUv * 640.0 + floor(uTime * 24.0) * 0.17) - 0.5) * 0.028;
    lum = clamp(lum + grain * (0.25 + lum), 0.0, 1.0);

    // Warm archival monochrome tint (#EAE6DC -> 0.941, 0.925, 0.886)
    float curved = pow(lum, 0.95);
    vec3 col = curved * vec3(0.941, 0.925, 0.886);

    float outAlpha = clamp(max(m, smoothstep(0.004, 0.14, bgLum + eyeGlow)), 0.0, 1.0);
    gl_FragColor = vec4(col, outAlpha);
  }
`;

const LINE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vWorld;
  void main() {
    vWorld = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Optical Blueprint Geometry Shader (Synchronized with 8C Eclipse Light Blade)
 * Lines read cleanly at rest and flare sharply wherever the eclipse beam sweeps across.
 */
const LINE_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  varying vec2 vWorld;
  uniform float uSlitShift;
  uniform float uBaseOpacity;

  void main() {
    float radialFade = smoothstep(1.76, 1.12, length(vWorld));

    float slitCoord = vWorld.x * 0.895 - vWorld.y * 0.446 - uSlitShift;
    float slitDist = abs(slitCoord);
    float bladeLight = exp(-(slitDist * slitDist) / 0.24) * 0.72 + exp(-(slitDist * slitDist) / 1.15) * 0.28;

    float opacity = uBaseOpacity * (0.42 + 0.82 * bladeLight) * radialFade;
    gl_FragColor = vec4(0.935, 0.920, 0.882, opacity);
  }
`;

const ANNOT_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vWorld;
  void main() {
    vUv = uv;
    vWorld = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ANNOT_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec2 vWorld;
  uniform sampler2D uAnnot;
  uniform float uSlitShift;

  void main() {
    vec4 tex = texture2D(uAnnot, vUv);
    if (tex.a < 0.01) discard;

    float slitCoord = vWorld.x * 0.895 - vWorld.y * 0.446 - uSlitShift;
    float slitDist = abs(slitCoord);
    float bladeLight = exp(-(slitDist * slitDist) / 0.34) * 0.65 + exp(-(slitDist * slitDist) / 1.50) * 0.35;

    float alpha = tex.a * (0.42 + 0.58 * bladeLight);
    gl_FragColor = vec4(tex.rgb, alpha);
  }
`;

/**
 * ERLANG SHEN — Option 8C: Eclipse Light Blade (Chiaroscuro Film Noir)
 * + Precision Optical Blueprint & Mathematical Coordinate Construction System.
 */
export function PrismLogo3D({ scrollProgress = 0 }: PrismLogo3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(scrollProgress);
  progressRef.current = scrollProgress;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const width = container.clientWidth || 480;
    const height = container.clientHeight || 480;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(27.5, width / Math.max(1, height), 0.1, 100);
    camera.position.set(0, 0, 7.6);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const disposables: Array<{ dispose: () => void }> = [];
    const root = new THREE.Group();
    scene.add(root);

    // -------------------------------------------------------------------------
    // 1. CENTER EMBLEM (z = 0): Option 8C Eclipse Light Blade Relief Shader
    // -------------------------------------------------------------------------
    const { maskTex, heightTex } = createReliefTextures();
    const emblemGeo = new THREE.PlaneGeometry(PLANE_WORLD_SIZE, PLANE_WORLD_SIZE, 1, 1);
    disposables.push(maskTex, heightTex, emblemGeo);

    const emblemUniforms = {
      uMask: { value: maskTex },
      uHeight: { value: heightTex },
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uSlitShift: { value: 0 },
    };

    const emblemMat = new THREE.ShaderMaterial({
      uniforms: emblemUniforms,
      vertexShader: EMBLEM_VERTEX_SHADER,
      fragmentShader: EMBLEM_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    disposables.push(emblemMat);
    root.add(new THREE.Mesh(emblemGeo, emblemMat));

    // -------------------------------------------------------------------------
    // 2. THREE-TIER OPTICAL BLUEPRINT & COORDINATE GEOMETRY (z = +0.016)
    //    Zero concentric circles — authentic CAD construction vectors,
    //    Vernier coordinate scales, architectural dimensions & vertex callouts.
    // -------------------------------------------------------------------------
    const tier1Uniforms = { uSlitShift: { value: 0 }, uBaseOpacity: { value: 0.56 } };
    const tier2Uniforms = { uSlitShift: { value: 0 }, uBaseOpacity: { value: 0.34 } };
    const tier3Uniforms = { uSlitShift: { value: 0 }, uBaseOpacity: { value: 0.19 } };

    const makeLineMat = (uniforms: { uSlitShift: { value: number }; uBaseOpacity: { value: number } }) => {
      const m = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: LINE_VERTEX_SHADER,
        fragmentShader: LINE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
      });
      disposables.push(m);
      return m;
    };

    const tier1Mat = makeLineMat(tier1Uniforms);
    const tier2Mat = makeLineMat(tier2Uniforms);
    const tier3Mat = makeLineMat(tier3Uniforms);

    const linesGroup = new THREE.Group();
    linesGroup.position.z = 0.016;
    root.add(linesGroup);

    // --- TIER 1: Primary axes, L-corner bounding frame, vertex '+' markers, dimension ticks ---
    const tier1Pts: THREE.Vector3[] = [
      // Central X & Y optical axes slicing through the Third Eye
      new THREE.Vector3(0, -1.56, 0),
      new THREE.Vector3(0, 1.56, 0),
      new THREE.Vector3(-1.58, 0, 0),
      new THREE.Vector3(1.58, 0, 0),
    ];

    // 4 L-corner viewfinder registration brackets locking exact bounding box (±0.69, ±1.00)
    const bx = 0.69;
    const by = 1.0;
    const cornerLen = 0.095;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        tier1Pts.push(
          new THREE.Vector3(sx * bx, sy * by, 0),
          new THREE.Vector3(sx * (bx - cornerLen), sy * by, 0),
          new THREE.Vector3(sx * bx, sy * by, 0),
          new THREE.Vector3(sx * bx, sy * (by - cornerLen), 0),
        );
      }
    }

    // Precision '+' crosshairs on actual Concept 3 vertices
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        pushCrossMarker(tier1Pts, sx * 0.35, sy * 0.66, 0.032); // Crescent horns
        pushCrossMarker(tier1Pts, sx * 0.205, sy * 0.41, 0.022); // Eye framing corners
      }
      pushCrossMarker(tier1Pts, sx * 0.69, 0, 0.034); // Outer crescent extremes
    }
    pushCrossMarker(tier1Pts, 0, 1.0, 0.032); // Top spear tip
    pushCrossMarker(tier1Pts, 0, -1.0, 0.032); // Bottom spear tip

    // Architectural 45° dimension ticks at total height (x = -1.05) & width (y = +1.18)
    pushArchTick(tier1Pts, -1.05, 1.0, 0.032);
    pushArchTick(tier1Pts, -1.05, -1.0, 0.032);
    pushArchTick(tier1Pts, -0.69, 1.18, 0.032);
    pushArchTick(tier1Pts, 0.69, 1.18, 0.032);

    // Major ticks on Right Vertical Vernier Ruler (x = +1.08) at real structural Y coordinates
    const majorYs = [-1.0, -0.66, -0.41, 0.0, 0.41, 0.66, 1.0];
    for (const my of majorYs) {
      tier1Pts.push(new THREE.Vector3(1.03, my, 0), new THREE.Vector3(1.14, my, 0));
    }
    // Major ticks on Bottom Horizontal Scale (y = -1.18) at real structural X coordinates
    const majorXs = [-0.69, -0.35, -0.205, 0.0, 0.205, 0.35, 0.69];
    for (const mx of majorXs) {
      tier1Pts.push(new THREE.Vector3(mx, -1.13, 0), new THREE.Vector3(mx, -1.23, 0));
    }

    const tier1Geo = new THREE.BufferGeometry().setFromPoints(tier1Pts);
    disposables.push(tier1Geo);
    linesGroup.add(new THREE.LineSegments(tier1Geo, tier1Mat));

    // --- TIER 2: Primary tangent rails, Vernier spines, dimension bars, 45° leader callouts ---
    const tier2Pts: THREE.Vector3[] = [
      // Bounding tangents: spear tips (y = ±1.00) & outer blades (x = ±0.69)
      new THREE.Vector3(-1.14, 1.0, 0),
      new THREE.Vector3(1.08, 1.0, 0),
      new THREE.Vector3(-1.14, -1.0, 0),
      new THREE.Vector3(1.08, -1.0, 0),
      new THREE.Vector3(-0.69, -1.24, 0),
      new THREE.Vector3(-0.69, 1.24, 0),
      new THREE.Vector3(0.69, -1.24, 0),
      new THREE.Vector3(0.69, 1.24, 0),

      // Crescent horn rails (y = ±0.66) & Eye outer vertical tangents (x = ±0.205)
      new THREE.Vector3(-0.92, 0.66, 0),
      new THREE.Vector3(1.08, 0.66, 0),
      new THREE.Vector3(-0.92, -0.66, 0),
      new THREE.Vector3(1.08, -0.66, 0),
      new THREE.Vector3(-0.205, -1.18, 0),
      new THREE.Vector3(-0.205, 1.12, 0),
      new THREE.Vector3(0.205, -1.18, 0),
      new THREE.Vector3(0.205, 1.12, 0),

      // Left architectural height dimension bar (H = 200u) & top width dimension bar (W = 138u)
      new THREE.Vector3(-1.05, -1.06, 0),
      new THREE.Vector3(-1.05, 1.06, 0),
      new THREE.Vector3(-0.76, 1.18, 0),
      new THREE.Vector3(0.76, 1.18, 0),

      // Right vertical Vernier ruler spine & bottom horizontal scale spine
      new THREE.Vector3(1.08, -1.04, 0),
      new THREE.Vector3(1.08, 1.04, 0),
      new THREE.Vector3(-0.74, -1.18, 0),
      new THREE.Vector3(0.74, -1.18, 0),

      // 45° technical leader callout elbows pointing to exact geometric features:
      // 1) Apex (0, 1.00) -> top-right label
      new THREE.Vector3(0.0, 1.0, 0),
      new THREE.Vector3(0.14, 1.07, 0),
      new THREE.Vector3(0.14, 1.07, 0),
      new THREE.Vector3(0.31, 1.07, 0),

      // 2) Horn P1 (0.35, 0.66) -> right callout
      new THREE.Vector3(0.35, 0.66, 0),
      new THREE.Vector3(0.48, 0.79, 0),
      new THREE.Vector3(0.48, 0.79, 0),
      new THREE.Vector3(0.75, 0.79, 0),

      // 3) Iris aperture ring (0.135, 0.0) -> lower-right callout
      new THREE.Vector3(0.135, 0.0, 0),
      new THREE.Vector3(0.40, -0.26, 0),
      new THREE.Vector3(0.40, -0.26, 0),
      new THREE.Vector3(0.73, -0.26, 0),

      // 4) Left outer crescent (-0.69, 0.0) -> upper-left callout
      new THREE.Vector3(-0.69, 0.0, 0),
      new THREE.Vector3(-0.69, 0.48, 0),
      new THREE.Vector3(-0.69, 0.48, 0),
      new THREE.Vector3(-0.76, 0.55, 0),

      // 5) Eye shoulder (-0.205, -0.41) -> lower-left callout
      new THREE.Vector3(-0.205, -0.41, 0),
      new THREE.Vector3(-0.32, -0.52, 0),
      new THREE.Vector3(-0.32, -0.52, 0),
      new THREE.Vector3(-0.75, -0.52, 0),

      // 6) Bottom apex (0, -1.00) -> lower-right coordinate tag
      new THREE.Vector3(0.0, -1.0, 0),
      new THREE.Vector3(0.09, -1.06, 0),
      new THREE.Vector3(0.09, -1.06, 0),
      new THREE.Vector3(0.22, -1.06, 0),
    ];

    // Minor Vernier graduations every 0.10 unit along right ruler & bottom scale
    for (let i = -10; i <= 10; i++) {
      const y = i * 0.1;
      const isHalf = i % 5 === 0;
      tier2Pts.push(
        new THREE.Vector3(1.08, y, 0),
        new THREE.Vector3(1.08 + (isHalf ? 0.048 : 0.026), y, 0),
      );
    }
    for (let i = -7; i <= 7; i++) {
      const x = i * 0.1;
      if (Math.abs(x) > 0.695) continue;
      const isHalf = i % 5 === 0;
      tier2Pts.push(
        new THREE.Vector3(x, -1.18, 0),
        new THREE.Vector3(x, -1.18 - (isHalf ? 0.042 : 0.024), 0),
      );
    }

    const tier2Geo = new THREE.BufferGeometry().setFromPoints(tier2Pts);
    disposables.push(tier2Geo);
    linesGroup.add(new THREE.LineSegments(tier2Geo, tier2Mat));

    // --- TIER 3: Internal sub-construction geometry, diamond structural chords & local tangent arcs ---
    const tier3Pts: THREE.Vector3[] = [
      // Vertical horn construction planes (x = ±0.35)
      new THREE.Vector3(-0.35, -1.18, 0),
      new THREE.Vector3(-0.35, 1.06, 0),
      new THREE.Vector3(0.35, -1.18, 0),
      new THREE.Vector3(0.35, 1.06, 0),

      // Inner blade notch planes (x = ±0.23, y = ±0.13)
      new THREE.Vector3(-0.23, -0.78, 0),
      new THREE.Vector3(-0.23, 0.78, 0),
      new THREE.Vector3(0.23, -0.78, 0),
      new THREE.Vector3(0.23, 0.78, 0),
      new THREE.Vector3(-0.84, 0.13, 0),
      new THREE.Vector3(0.84, 0.13, 0),
      new THREE.Vector3(-0.84, -0.13, 0),
      new THREE.Vector3(0.84, -0.13, 0),

      // Eye almond vertical apex planes (y = ±0.41)
      new THREE.Vector3(-0.86, 0.41, 0),
      new THREE.Vector3(1.08, 0.41, 0),
      new THREE.Vector3(-0.86, -0.41, 0),
      new THREE.Vector3(1.08, -0.41, 0),

      // Structural diamond construction chords linking spear tips (0, ±1.00) -> outer blades (±0.69, 0)
      new THREE.Vector3(0.0, 1.0, 0),
      new THREE.Vector3(0.69, 0.0, 0),
      new THREE.Vector3(0.69, 0.0, 0),
      new THREE.Vector3(0.0, -1.0, 0),
      new THREE.Vector3(0.0, -1.0, 0),
      new THREE.Vector3(-0.69, 0.0, 0),
      new THREE.Vector3(-0.69, 0.0, 0),
      new THREE.Vector3(0.0, 1.0, 0),

      // Secondary horn-to-apex tangent construction vectors (0, ±1.00) -> (±0.35, ±0.66) extended slightly
      new THREE.Vector3(-0.49, 0.525, 0),
      new THREE.Vector3(0.14, 1.135, 0),
      new THREE.Vector3(0.49, 0.525, 0),
      new THREE.Vector3(-0.14, 1.135, 0),
      new THREE.Vector3(-0.49, -0.525, 0),
      new THREE.Vector3(0.14, -1.135, 0),
      new THREE.Vector3(0.49, -0.525, 0),
      new THREE.Vector3(-0.14, -1.135, 0),

      // Subtle 26.5° optical light-axis reference hairlines echoing the 8C slit angle
      new THREE.Vector3(-0.56, -1.12, 0),
      new THREE.Vector3(0.56, 1.12, 0),
    ];

    // Strictly local open tangent arcs (only ~44° each, NEVER closed concentric circles)
    // tracing the outer Bezier curvature of the twin crescent blades & inner iris aperture
    pushOpenArc(tier3Pts, 0.0, 0.0, 0.74, -24, 24, 24);
    pushOpenArc(tier3Pts, 0.0, 0.0, 0.74, 156, 204, 24);
    pushOpenArc(tier3Pts, 0.0, 0.0, 0.195, 22, 68, 16);
    pushOpenArc(tier3Pts, 0.0, 0.0, 0.195, 202, 248, 16);

    const tier3Geo = new THREE.BufferGeometry().setFromPoints(tier3Pts);
    disposables.push(tier3Geo);
    linesGroup.add(new THREE.LineSegments(tier3Geo, tier3Mat));

    // -------------------------------------------------------------------------
    // 3. CRISP COORDINATE ANNOTATIONS LAYER (z = +0.024)
    //    Synchronized with the 8C Eclipse Light Blade so readouts illuminate live.
    // -------------------------------------------------------------------------
    const annotTex = createBlueprintAnnotationsTexture();
    const annotGeo = new THREE.PlaneGeometry(PLANE_WORLD_SIZE, PLANE_WORLD_SIZE, 1, 1);
    const annotUniforms = {
      uAnnot: { value: annotTex },
      uSlitShift: { value: 0 },
    };
    const annotMat = new THREE.ShaderMaterial({
      uniforms: annotUniforms,
      vertexShader: ANNOT_VERTEX_SHADER,
      fragmentShader: ANNOT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    disposables.push(annotTex, annotGeo, annotMat);

    const annotMesh = new THREE.Mesh(annotGeo, annotMat);
    annotMesh.position.z = 0.024;
    root.add(annotMesh);

    // -------------------------------------------------------------------------
    // 4. INTERACTION & ANIMATION LOOP (Dead-level at rest, eclipse slit glides)
    // -------------------------------------------------------------------------
    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;

    const onPointerMove = (e: MouseEvent) => {
      pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    window.addEventListener("mousemove", onPointerMove, { passive: true });

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = prefersReduced ? 0 : clock.getElapsedTime();
      const p = progressRef.current;

      smoothX += (pointerX - smoothX) * 0.055;
      smoothY += (pointerY - smoothY) * 0.055;

      // Gentle eclipse light-blade drift at rest + responsive pointer sweep across the blueprint
      const idleBreath = prefersReduced ? 0 : Math.sin(t * 0.55) * 0.18;
      const slitShift = idleBreath + smoothX * 0.45 + (p - 0.5) * 0.18;

      emblemUniforms.uTime.value = t;
      emblemUniforms.uMouse.value.set(smoothX, smoothY);
      emblemUniforms.uScroll.value = p;
      emblemUniforms.uSlitShift.value = slitShift;

      tier1Uniforms.uSlitShift.value = slitShift;
      tier2Uniforms.uSlitShift.value = slitShift;
      tier3Uniforms.uSlitShift.value = slitShift;
      annotUniforms.uSlitShift.value = slitShift;

      // Subtle architectural perspective tilt (dead-level at rest so coordinate rails stay razor-true)
      const targetRotY = smoothX * 0.085;
      const targetRotX = smoothY * 0.065;
      root.rotation.y += (targetRotY - root.rotation.y) * 0.08;
      root.rotation.x += (targetRotX - root.rotation.x) * 0.08;

      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 480;
      const h = container.clientHeight || 480;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", onPointerMove);
      window.removeEventListener("resize", onResize);
      for (const item of disposables) item.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={containerRef} className="h-full w-full select-none" aria-hidden="true" />;
}

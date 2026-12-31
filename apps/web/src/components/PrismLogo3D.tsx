"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

interface PrismLogo3DProps {
  scrollProgress?: number;
}

/**
 * Exact coordinate mapping:
 * Emblem SVG viewBox is 200x220 centered at (100, 110).
 * We map 100 SVG units -> 1.00 Three.js world unit inside a 2.80 x 2.80 plane.
 * Exact vertices in world space:
 *   - Spear tips:        (0, ±1.00)
 *   - Crescent outer x:  (±0.69, 0)
 *   - Crescent horns:    (±0.35, ±0.66)
 *   - Eye outer width:   (±0.205, 0)
 *   - Iris radius:       0.135
 */
const PLANE_WORLD_SIZE = 2.8;

function createEmblemTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    // 1.00 world unit = (1.0 / PLANE_WORLD_SIZE) * size pixels = 100 SVG units
    const pxPerSvgUnit = size / (PLANE_WORLD_SIZE * 100);
    ctx.translate(size / 2, size / 2);
    ctx.scale(pxPerSvgUnit, pxPerSvgUnit);
    ctx.translate(-100, -110);

    ctx.fillStyle = "#ffffff";

    // Left crescent halberd blade
    ctx.fill(
      new Path2D(
        "M 65 44 C 20 72, 20 148, 65 176 C 57 151, 61 134, 77 123 L 77 97 C 61 86, 57 69, 65 44 Z",
      ),
    );

    // Right crescent halberd blade
    ctx.fill(
      new Path2D(
        "M 135 44 C 180 72, 180 148, 135 176 C 143 151, 139 134, 123 123 L 123 97 C 139 86, 143 69, 135 44 Z",
      ),
    );

    // Central vertical spear needle + almond optical aperture cutout
    ctx.fill(
      new Path2D(
        "M 100 10 L 106.5 58 C 115.5 74, 120.5 92, 120.5 110 C 120.5 128, 115.5 146, 106.5 162 L 100 210 L 93.5 162 C 84.5 146, 79.5 128, 79.5 110 C 79.5 92, 84.5 74, 93.5 58 Z M 100 69 C 110.5 82.5, 113.5 96, 113.5 110 C 113.5 124, 110.5 137.5, 100 151 C 89.5 137.5, 86.5 124, 86.5 110 C 86.5 96, 89.5 82.5, 100 69 Z",
      ),
      "evenodd",
    );

    // Inner optical lens ring (Third Eye / aperture iris)
    ctx.fill(
      new Path2D(
        "M 100 96.5 A 13.5 13.5 0 1 0 100 123.5 A 13.5 13.5 0 1 0 100 96.5 Z M 100 101 A 9 9 0 1 1 100 119 A 9 9 0 1 1 100 101 Z",
      ),
      "evenodd",
    );

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makeCircleGeometry(radius: number, segments = 160, cx = 0, cy = 0): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 0));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

const EMBLEM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const EMBLEM_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  uniform sampler2D uMask;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uScroll;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    float alpha = texture2D(uMask, vUv).a;
    if (alpha < 0.02) discard;

    vec2 c = vUv - 0.5;

    // Clean archival monochrome ivory (#EAE6DC) with smooth sculpted falloff (no noisy stripes)
    vec3 shadowTone = vec3(0.76, 0.745, 0.71);
    vec3 ivoryTone  = vec3(0.925, 0.910, 0.875);
    vec3 pureWhite  = vec3(1.0, 0.996, 0.988);

    // Interactive studio key-light following pointer
    vec2 lightPos = vec2(0.5 + uMouse.x * 0.28, 0.5 - uMouse.y * 0.28);
    float light = smoothstep(0.65, 0.0, length(vUv - lightPos));

    // Restrained cinema projector anamorphic sheen gliding diagonally across the emblem
    float sweepCycle = fract(uTime * 0.11 + uScroll * 0.25) * 2.6 - 0.8;
    float sweepCoord = vUv.x * 0.75 + vUv.y * 0.42;
    float sheen = exp(-pow((sweepCoord - sweepCycle) * 6.5, 2.0));

    // Razor-sharp negative hairline engraved along exact center X & Y axes
    float vHair = smoothstep(0.0018, 0.0004, abs(c.x));
    float hHair = smoothstep(0.0018, 0.0004, abs(c.y));
    float axisCut = max(vHair, hHair) * 0.36;

    // Ultra-subtle 35mm fine archival grain
    float grain = (hash(vUv * 512.0 + floor(uTime * 24.0) * 0.13) - 0.5) * 0.032;

    vec3 col = mix(shadowTone, ivoryTone, 0.55 + 0.45 * light);
    col = mix(col, pureWhite, sheen * 0.58);
    col = mix(col, vec3(0.05), axisCut);
    col += grain;

    gl_FragColor = vec4(col, alpha);
  }
`;

const GEOMETRY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GEOMETRY_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;

  varying vec3 vLocalPos;
  uniform float uTime;
  uniform float uBaseOpacity;

  void main() {
    // Subtle luminous pulse traveling radially outward along the Euclidean geometry
    float r = length(vLocalPos.xy);
    float wave = 0.5 + 0.5 * sin(r * 4.5 - uTime * 1.15);
    float opacity = uBaseOpacity * (0.72 + 0.48 * wave);
    gl_FragColor = vec4(0.918, 0.902, 0.863, opacity);
  }
`;

/**
 * ERLANG SHEN — Precision Monochrome Three.js + GLSL Euclidean Geometry Emblem
 * Co-planar 1:1 tangent construction (zero crooked offset), restrained GLSL
 * projector light-sweep & radial geometric pulse, gentle pointer parallax.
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

    const width = container.clientWidth || 400;
    const height = container.clientHeight || 400;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, width / Math.max(1, height), 0.1, 100);
    camera.position.set(0, 0, 7.2);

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
    // 1. EXACT CO-PLANAR EUCLIDEAN CONSTRUCTION LINES (z = -0.02 & z = +0.02)
    //    Every single rail kisses the exact mathematical vertex of Concept 3!
    // -------------------------------------------------------------------------
    const primaryLineUniforms = { uTime: { value: 0 }, uBaseOpacity: { value: 0.42 } };
    const secondaryLineUniforms = { uTime: { value: 0 }, uBaseOpacity: { value: 0.18 } };

    const primaryLineMat = new THREE.ShaderMaterial({
      uniforms: primaryLineUniforms,
      vertexShader: GEOMETRY_VERTEX_SHADER,
      fragmentShader: GEOMETRY_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    const secondaryLineMat = new THREE.ShaderMaterial({
      uniforms: secondaryLineUniforms,
      vertexShader: GEOMETRY_VERTEX_SHADER,
      fragmentShader: GEOMETRY_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });
    disposables.push(primaryLineMat, secondaryLineMat);

    // Circumcircle passing through both spear tips (r = 1.00)
    const circumCircleGeo = makeCircleGeometry(1.0, 160);
    // Inner circle tangent to outer crescent blade arcs (r = 0.69)
    const bladeCircleGeo = makeCircleGeometry(0.69, 160);
    // Outer orbital framing ring (r = 1.24)
    const outerRingGeo = makeCircleGeometry(1.24, 160);
    // Left & right compass construction circles carving the inner crescent curves
    const leftArcGeo = makeCircleGeometry(0.56, 128, -0.42, 0);
    const rightArcGeo = makeCircleGeometry(0.56, 128, 0.42, 0);
    disposables.push(circumCircleGeo, bladeCircleGeo, outerRingGeo, leftArcGeo, rightArcGeo);

    const circlesGroup = new THREE.Group();
    circlesGroup.position.z = -0.02;
    circlesGroup.add(
      new THREE.Line(circumCircleGeo, primaryLineMat),
      new THREE.Line(bladeCircleGeo, secondaryLineMat),
      new THREE.Line(outerRingGeo, secondaryLineMat),
      new THREE.Line(leftArcGeo, secondaryLineMat),
      new THREE.Line(rightArcGeo, secondaryLineMat),
    );
    root.add(circlesGroup);

    // Slowly rotating minimal celestial ring (only 12 subtle hour/zodiac ticks, zero clutter)
    const dialGroup = new THREE.Group();
    dialGroup.position.z = -0.06;
    const dialPositions: number[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      dialPositions.push(
        Math.cos(a) * 1.21,
        Math.sin(a) * 1.21,
        0,
        Math.cos(a) * 1.28,
        Math.sin(a) * 1.28,
        0,
      );
    }
    const dialGeo = new THREE.BufferGeometry();
    dialGeo.setAttribute("position", new THREE.Float32BufferAttribute(dialPositions, 3));
    disposables.push(dialGeo);
    dialGroup.add(new THREE.LineSegments(dialGeo, primaryLineMat));
    root.add(dialGroup);

    // -------------------------------------------------------------------------
    // 2. CENTER EMBLEM (z = 0): Custom GLSL Shader Material
    // -------------------------------------------------------------------------
    const emblemTex = createEmblemTexture();
    const emblemGeo = new THREE.PlaneGeometry(PLANE_WORLD_SIZE, PLANE_WORLD_SIZE, 1, 1);
    disposables.push(emblemTex, emblemGeo);

    const emblemUniforms = {
      uMask: { value: emblemTex },
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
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
    // 3. EXACT TANGENT STRAIGHTEDGE LINES (z = +0.02): Cutting Cleanly Across
    // -------------------------------------------------------------------------
    const frontLinesGroup = new THREE.Group();
    frontLinesGroup.position.z = 0.02;
    root.add(frontLinesGroup);

    // Central X & Y axes slicing straight through the Third Eye
    const axesGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -1.48, 0),
      new THREE.Vector3(0, 1.48, 0),
      new THREE.Vector3(-1.48, 0, 0),
      new THREE.Vector3(1.48, 0, 0),
    ]);
    disposables.push(axesGeo);
    frontLinesGroup.add(new THREE.LineSegments(axesGeo, primaryLineMat));

    // Exact tangent rails kissing spear tips (y = ±1.00), crescent outer edges (x = ±0.69),
    // crescent horn tips (y = ±0.66), and central eye shoulders (x = ±0.205)
    const tangentsGeo = new THREE.BufferGeometry().setFromPoints([
      // Top & bottom spear tip tangents
      new THREE.Vector3(-1.12, 1.0, 0),
      new THREE.Vector3(1.12, 1.0, 0),
      new THREE.Vector3(-1.12, -1.0, 0),
      new THREE.Vector3(1.12, -1.0, 0),
      // Left & right outer crescent tangents
      new THREE.Vector3(-0.69, -1.18, 0),
      new THREE.Vector3(-0.69, 1.18, 0),
      new THREE.Vector3(0.69, -1.18, 0),
      new THREE.Vector3(0.69, 1.18, 0),
      // Crescent horn horizontal guides
      new THREE.Vector3(-0.96, 0.66, 0),
      new THREE.Vector3(0.96, 0.66, 0),
      new THREE.Vector3(-0.96, -0.66, 0),
      new THREE.Vector3(0.96, -0.66, 0),
      // Eye outer vertical guides
      new THREE.Vector3(-0.205, -1.12, 0),
      new THREE.Vector3(-0.205, 1.12, 0),
      new THREE.Vector3(0.205, -1.12, 0),
      new THREE.Vector3(0.205, 1.12, 0),
      // Golden diagonal chords (45° & 135°)
      new THREE.Vector3(-0.96, -0.96, 0),
      new THREE.Vector3(0.96, 0.96, 0),
      new THREE.Vector3(-0.96, 0.96, 0),
      new THREE.Vector3(0.96, -0.96, 0),
    ]);
    disposables.push(tangentsGeo);
    frontLinesGroup.add(new THREE.LineSegments(tangentsGeo, secondaryLineMat));

    // -------------------------------------------------------------------------
    // 4. INTERACTION & ANIMATION LOOP (Dead-level at rest, gentle tilt on hover)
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

      smoothX += (pointerX - smoothX) * 0.06;
      smoothY += (pointerY - smoothY) * 0.06;

      emblemUniforms.uTime.value = t;
      emblemUniforms.uMouse.value.set(smoothX, smoothY);
      emblemUniforms.uScroll.value = p;
      primaryLineUniforms.uTime.value = t;
      secondaryLineUniforms.uTime.value = t;

      // Subtle, dignified 3D perspective response (stays dead-straight at rest)
      const targetRotY = smoothX * 0.14;
      const targetRotX = smoothY * 0.10;
      root.rotation.y += (targetRotY - root.rotation.y) * 0.08;
      root.rotation.x += (targetRotX - root.rotation.x) * 0.08;

      // Quiet celestial dial rotation
      dialGroup.rotation.z = prefersReduced ? 0 : t * 0.06 + p * 0.65;

      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 400;
      const h = container.clientHeight || 400;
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

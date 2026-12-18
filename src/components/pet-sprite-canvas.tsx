"use client";

import { useEffect, useRef } from "react";
import type { PetMood, PetStageNum } from "@/lib/pet-shared";

export type WingActivityMode =
  | "idle"
  | "excited"
  | "frantic"
  | "tired"
  | "sick";

export type PetExpression =
  | "default"
  | "blink"
  | "sleep"
  | "happy"
  | "squint"
  | "surprised"
  | "dizzy";

interface PetSpriteCanvasProps {
  src: string;
  alt: string;
  stage: PetStageNum;
  mood: PetMood;
  wingMode: WingActivityMode;
  expression?: PetExpression;
  size: number;
  className?: string;
}

type StageFaceRig = {
  faceFill: string;
  faceFillTransparent: string;
  lineColor: string;
  eyeL: [number, number];
  eyeR: [number, number];
  eyeRx: number;
  eyeRy: number;
  mouth: [number, number];
  mouthRx: number;
  mouthRy: number;
  cheekL: [number, number];
  cheekR: [number, number];
};

// Visually verified on 320x320 sprites so zero eye-rim or eyelash residue peeks out
const STAGE_FACE_RIGS: Record<PetStageNum, StageFaceRig> = {
  1: {
    faceFill: "rgba(222, 239, 248, 1)",
    faceFillTransparent: "rgba(222, 239, 248, 0)",
    lineColor: "#283b54",
    eyeL: [119, 189],
    eyeR: [201, 189],
    eyeRx: 33,
    eyeRy: 31,
    mouth: [160, 217],
    mouthRx: 16,
    mouthRy: 13,
    cheekL: [108, 206],
    cheekR: [210, 206],
  },
  2: {
    faceFill: "rgba(254, 232, 214, 1)",
    faceFillTransparent: "rgba(254, 232, 214, 0)",
    lineColor: "#4e302c",
    eyeL: [122, 155],
    eyeR: [197, 155],
    eyeRx: 32,
    eyeRy: 27,
    mouth: [159, 179],
    mouthRx: 16,
    mouthRy: 12,
    cheekL: [110, 172],
    cheekR: [208, 172],
  },
  3: {
    faceFill: "rgba(253, 234, 221, 1)",
    faceFillTransparent: "rgba(253, 234, 221, 0)",
    lineColor: "#472e2b",
    eyeL: [123, 136],
    eyeR: [197, 136],
    eyeRx: 32,
    eyeRy: 26,
    mouth: [160, 160],
    mouthRx: 16,
    mouthRy: 12,
    cheekL: [112, 152],
    cheekR: [208, 152],
  },
  4: {
    faceFill: "rgba(255, 234, 221, 1)",
    faceFillTransparent: "rgba(255, 234, 221, 0)",
    lineColor: "#4b312d",
    eyeL: [126, 149],
    eyeR: [194, 149],
    eyeRx: 30,
    eyeRy: 24,
    mouth: [160, 172],
    mouthRx: 15,
    mouthRy: 12,
    cheekL: [115, 164],
    cheekR: [205, 164],
  },
};

type MaskShape =
  | { kind: "ellipse"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "poly"; pts: ReadonlyArray<readonly [number, number]> };

// Visually verified 320x320 foreground masks (head + hair + twin-tails + arms + wand + body)
// so wing flapping NEVER pulls, stretches, or tears hair, hood, arms, or wand.
const FOREGROUND_MASKS: Record<string, ReadonlyArray<MaskShape>> = {
  "2_normal": [
    { kind: "poly", pts: [[0, 0], [320, 0], [320, 162], [0, 162]] },
    { kind: "ellipse", x1: 64, y1: 40, x2: 256, y2: 210 },
    { kind: "poly", pts: [[74, 184], [118, 194], [116, 224], [80, 214]] },
    { kind: "poly", pts: [[246, 184], [202, 194], [204, 224], [240, 214]] },
    { kind: "poly", pts: [[108, 190], [212, 190], [212, 320], [108, 320]] },
  ],
  "2_hungry": [
    { kind: "poly", pts: [[0, 0], [320, 0], [320, 166], [0, 166]] },
    { kind: "ellipse", x1: 64, y1: 40, x2: 256, y2: 212 },
    { kind: "poly", pts: [[108, 192], [212, 192], [212, 320], [108, 320]] },
  ],
  "2_sick": [
    { kind: "poly", pts: [[0, 0], [320, 0], [320, 196], [0, 196]] },
    { kind: "ellipse", x1: 64, y1: 40, x2: 256, y2: 214 },
    { kind: "poly", pts: [[108, 194], [212, 194], [212, 320], [108, 320]] },
  ],
  "3_normal": [
    {
      kind: "poly",
      pts: [
        [42, 0], [260, 0], [266, 118], [264, 170], [242, 188],
        [78, 188], [56, 170], [54, 114], [42, 72],
      ],
    },
    { kind: "poly", pts: [[84, 182], [126, 192], [120, 222], [82, 210]] },
    { kind: "poly", pts: [[236, 182], [194, 192], [200, 222], [238, 210]] },
    {
      kind: "poly",
      pts: [[100, 184], [220, 184], [224, 256], [196, 320], [124, 320], [96, 256]],
    },
  ],
  "3_hungry": [
    {
      kind: "poly",
      pts: [
        [42, 0], [260, 0], [266, 118], [264, 176], [240, 190],
        [80, 190], [56, 176], [54, 114], [42, 72],
      ],
    },
    {
      kind: "poly",
      pts: [[100, 184], [220, 184], [224, 260], [196, 320], [124, 320], [96, 260]],
    },
  ],
  "3_sick": [
    { kind: "poly", pts: [[0, 0], [320, 0], [320, 190], [0, 190]] },
    {
      kind: "poly",
      pts: [[100, 184], [220, 184], [224, 260], [202, 320], [118, 320], [96, 260]],
    },
  ],
  "4_normal": [
    {
      kind: "poly",
      pts: [
        [40, 0], [280, 0], [280, 116], [286, 162], [272, 196],
        [234, 196], [210, 192], [110, 192], [86, 196],
        [48, 196], [34, 162], [40, 116],
      ],
    },
    {
      kind: "poly",
      pts: [[204, 182], [232, 122], [264, 122], [264, 172], [222, 234], [202, 224]],
    },
    { kind: "poly", pts: [[88, 200], [126, 190], [126, 222], [90, 234]] },
    {
      kind: "poly",
      pts: [[96, 184], [224, 184], [232, 264], [196, 320], [124, 320], [88, 264]],
    },
  ],
  "4_hungry": [
    {
      kind: "poly",
      pts: [
        [36, 0], [284, 0], [284, 122], [290, 172], [278, 198],
        [234, 198], [210, 194], [110, 194], [86, 198],
        [42, 198], [30, 172], [36, 122],
      ],
    },
    {
      kind: "poly",
      pts: [[94, 186], [226, 186], [232, 266], [196, 320], [124, 320], [88, 266]],
    },
  ],
  "4_sick": [
    { kind: "poly", pts: [[0, 0], [320, 0], [320, 198], [0, 198]] },
    {
      kind: "poly",
      pts: [[92, 186], [228, 186], [232, 270], [202, 320], [118, 320], [88, 270]],
    },
  ],
};

type LayeredSprite = {
  bodyCanvas: HTMLCanvasElement;
  wingCanvas: HTMLCanvasElement;
};

const IMAGE_CACHE = new Map<string, HTMLImageElement>();
const LAYER_CACHE = new Map<string, LayeredSprite>();

function traceMaskShapes(
  ctx: CanvasRenderingContext2D,
  shapes: ReadonlyArray<MaskShape>,
  sx: number,
  sy: number,
) {
  ctx.beginPath();
  for (const shape of shapes) {
    if (shape.kind === "ellipse") {
      const cx = ((shape.x1 + shape.x2) / 2) * sx;
      const cy = ((shape.y1 + shape.y2) / 2) * sy;
      const rx = ((shape.x2 - shape.x1) / 2) * sx;
      const ry = ((shape.y2 - shape.y1) / 2) * sy;
      ctx.moveTo(cx + rx, cy);
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    } else if (shape.pts.length > 0) {
      ctx.moveTo(shape.pts[0][0] * sx, shape.pts[0][1] * sy);
      for (let i = 1; i < shape.pts.length; i += 1) {
        ctx.lineTo(shape.pts[i][0] * sx, shape.pts[i][1] * sy);
      }
      ctx.closePath();
    }
  }
}

function getLayeredSprite(
  img: HTMLImageElement,
  src: string,
  stage: PetStageNum,
  mood: PetMood,
): LayeredSprite | null {
  if (stage === 1) return null;
  const cacheKey = `${src}|${stage}_${mood}`;
  const cached = LAYER_CACHE.get(cacheKey);
  if (cached) return cached;

  const shapes = FOREGROUND_MASKS[`${stage}_${mood}`];
  if (!shapes || typeof document === "undefined") return null;

  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const sx = W / 320;
  const sy = H / 320;

  // 1. Intact foreground body+hair+arms+wand layer (never sliced)
  const bodyCanvas = document.createElement("canvas");
  bodyCanvas.width = W;
  bodyCanvas.height = H;
  const bCtx = bodyCanvas.getContext("2d");
  if (!bCtx) return null;
  bCtx.save();
  traceMaskShapes(bCtx, shapes, sx, sy);
  bCtx.clip();
  bCtx.drawImage(img, 0, 0, W, H);
  bCtx.restore();

  // 2. Wing-only layer with zero hair/hood/arm/wand pixels
  const rawWing = document.createElement("canvas");
  rawWing.width = W;
  rawWing.height = H;
  const rCtx = rawWing.getContext("2d");
  if (!rCtx) return null;
  rCtx.drawImage(img, 0, 0, W, H);
  rCtx.save();
  rCtx.globalCompositeOperation = "destination-out";
  traceMaskShapes(rCtx, shapes, sx, sy);
  rCtx.fill();
  rCtx.lineWidth = 3 * sx;
  rCtx.lineJoin = "round";
  rCtx.stroke();
  rCtx.restore();

  // 3. Slight inward bleed behind bodyCanvas so wing flapping never shows a seam
  const wingCanvas = document.createElement("canvas");
  wingCanvas.width = W;
  wingCanvas.height = H;
  const wCtx = wingCanvas.getContext("2d");
  if (!wCtx) return null;
  wCtx.drawImage(rawWing, 0, 0);
  wCtx.globalCompositeOperation = "destination-over";
  const halfW = W / 2;
  for (const shift of [4 * sx, 8 * sx]) {
    // Left wing bleeds slightly rightward behind body
    wCtx.drawImage(rawWing, 0, 0, halfW, H, shift, 0, halfW, H);
    // Right wing bleeds slightly leftward behind body
    wCtx.drawImage(rawWing, halfW, 0, halfW, H, halfW - shift, 0, halfW, H);
  }
  wCtx.globalCompositeOperation = "source-over";

  const result = { bodyCanvas, wingCanvas };
  LAYER_CACHE.set(cacheKey, result);
  return result;
}

function loadCachedImage(src: string): Promise<HTMLImageElement> {
  const existing = IMAGE_CACHE.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      IMAGE_CACHE.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

function getWingParams(mode: WingActivityMode, mood: PetMood) {
  if (mode === "frantic") {
    return { freq: 24, foldAmp: 0.34, liftAmp: 15, breathAmp: 0.025 };
  }
  if (mode === "excited") {
    return { freq: 17.5, foldAmp: 0.3, liftAmp: 13, breathAmp: 0.022 };
  }
  if (mode === "sick" || mood === "sick") {
    return { freq: 3.2, foldAmp: 0.08, liftAmp: 3.5, breathAmp: 0.012 };
  }
  if (mode === "tired" || mood === "hungry") {
    return { freq: 5.0, foldAmp: 0.14, liftAmp: 5.5, breathAmp: 0.015 };
  }
  return { freq: 9.8, foldAmp: 0.24, liftAmp: 9.5, breathAmp: 0.018 };
}

function drawFacialOverlay(
  ctx: CanvasRenderingContext2D,
  stage: PetStageNum,
  mood: PetMood,
  expression: PetExpression,
  mapPoint: (sx: number, sy: number) => [number, number],
  unitScale: number,
  breathPhase: number,
) {
  if (expression === "default") return;
  // Sick artwork already has dedicated dizzy/spiral face; only override on sleep
  if (mood === "sick" && expression !== "sleep") return;

  const rig = STAGE_FACE_RIGS[stage];
  const [lx, ly] = mapPoint(rig.eyeL[0], rig.eyeL[1]);
  const [rx, ry] = mapPoint(rig.eyeR[0], rig.eyeR[1]);
  const [mx, my] = mapPoint(rig.mouth[0], rig.mouth[1]);
  const [clx, cly] = mapPoint(rig.cheekL[0], rig.cheekL[1]);
  const [crx, cry] = mapPoint(rig.cheekR[0], rig.cheekR[1]);

  const erx = rig.eyeRx * unitScale;
  const ery = rig.eyeRy * unitScale;
  const mrx = rig.mouthRx * unitScale;
  const mry = rig.mouthRy * unitScale;
  const lineW = Math.max(1.4, 4.2 * unitScale);

  const coverOval = (cx: number, cy: number, ox: number, oy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(ox, oy);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.08);
    grad.addColorStop(0, rig.faceFill);
    grad.addColorStop(0.78, rig.faceFill);
    grad.addColorStop(1, rig.faceFillTransparent);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 1.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const coverEyes = () => {
    coverOval(lx, ly, erx, ery);
    coverOval(rx, ry, erx, ery);
  };

  const coverMouth = () => {
    coverOval(mx, my, mrx, mry);
  };

  const drawRosyCheeks = (alpha = 0.34) => {
    ctx.fillStyle = `rgba(255, 130, 150, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(clx, cly, 12 * unitScale, 6.5 * unitScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(crx, cry, 12 * unitScale, 6.5 * unitScale, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  ctx.save();
  ctx.strokeStyle = rig.lineColor;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = lineW;

  if (expression === "blink" || expression === "sleep") {
    // Peaceful closed eyelids (downward gentle curves)
    coverEyes();
    const w = erx * 0.62;
    const dip = ery * (expression === "sleep" ? 0.32 : 0.22);

    ctx.beginPath();
    ctx.moveTo(lx - w, ly);
    ctx.quadraticCurveTo(lx, ly + dip * 2, lx + w, ly);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rx - w, ry);
    ctx.quadraticCurveTo(rx, ry + dip * 2, rx + w, ry);
    ctx.stroke();

    if (expression === "sleep") {
      // Soft sleeping 'o' mouth pulsing gently with breath
      coverMouth();
      const pulse = 1 + Math.sin(breathPhase) * 0.16;
      ctx.fillStyle = "#e38f95";
      ctx.beginPath();
      ctx.ellipse(
        mx,
        my + 1 * unitScale,
        5.5 * unitScale * pulse,
        6.5 * unitScale * pulse,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.lineWidth = Math.max(1.1, 2.8 * unitScale);
      ctx.stroke();
    }
  } else if (expression === "happy") {
    // Upturned crescent smiling eyes + warm blush
    coverEyes();
    drawRosyCheeks(0.32);
    const w = erx * 0.6;
    const arch = ery * 0.42;

    ctx.beginPath();
    ctx.moveTo(lx - w, ly + arch * 0.35);
    ctx.quadraticCurveTo(lx, ly - arch * 1.45, lx + w, ly + arch * 0.35);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rx - w, ry + arch * 0.35);
    ctx.quadraticCurveTo(rx, ry - arch * 1.45, rx + w, ry + arch * 0.35);
    ctx.stroke();
  } else if (expression === "squint") {
    // Adorable '> <' squeezed happy eyes + extra rosy cheeks
    coverEyes();
    drawRosyCheeks(0.42);
    const w = erx * 0.52;
    const h = ery * 0.36;

    // Left eye '>'
    ctx.beginPath();
    ctx.moveTo(lx - w, ly - h);
    ctx.lineTo(lx + w * 0.75, ly);
    ctx.lineTo(lx - w, ly + h);
    ctx.stroke();

    // Right eye '<'
    ctx.beginPath();
    ctx.moveTo(rx + w, ry - h);
    ctx.lineTo(rx - w * 0.75, ry);
    ctx.lineTo(rx + w, ry + h);
    ctx.stroke();
  } else if (expression === "surprised") {
    // Wide-eyed surprised 'o' mouth when picked up & dragged
    coverMouth();
    ctx.fillStyle = "#e78d96";
    ctx.beginPath();
    ctx.ellipse(mx, my, 7.2 * unitScale, 8.2 * unitScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1.1, 2.8 * unitScale);
    ctx.stroke();
    drawRosyCheeks(0.26);
  } else if (expression === "dizzy") {
    // Wobbly trembling eyelids + tiny wavy mouth
    coverEyes();
    const w = erx * 0.72;
    ctx.beginPath();
    ctx.moveTo(lx - w, ly + 2 * unitScale);
    ctx.lineTo(lx + w, ly - 3 * unitScale);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(rx - w, ry - 3 * unitScale);
    ctx.lineTo(rx + w, ry + 2 * unitScale);
    ctx.stroke();

    coverMouth();
    ctx.lineWidth = Math.max(1.2, 3.0 * unitScale);
    ctx.beginPath();
    ctx.moveTo(mx - 9 * unitScale, my + 1 * unitScale);
    ctx.quadraticCurveTo(
      mx - 4.5 * unitScale,
      my - 4 * unitScale,
      mx,
      my + 1 * unitScale,
    );
    ctx.quadraticCurveTo(
      mx + 4.5 * unitScale,
      my + 5 * unitScale,
      mx + 9 * unitScale,
      my + 1 * unitScale,
    );
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * 2D Live-style sprite renderer:
 * - Stage 2/3/4: Smoothly animates the left & right fairy wings around the shoulder pivot.
 * - Stage 1: Smoothly wiggles the top sprout leaf & breathes the flower bud.
 * - All stages: Automatic natural blinking + action-synced facial expressions.
 */
export function PetSpriteCanvas({
  src,
  alt,
  stage,
  mood,
  wingMode,
  expression = "default",
  size,
  className = "",
}: PetSpriteCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<{ src: string; img: HTMLImageElement } | null>(null);
  const propsRef = useRef({ src, stage, mood, wingMode, expression, size });
  propsRef.current = { src, stage, mood, wingMode, expression, size };

  useEffect(() => {
    let cancelled = false;
    loadCachedImage(src)
      .then((img) => {
        if (!cancelled) {
          imgRef.current = { src, img };
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let lastTime = performance.now();
    let phase = Math.random() * Math.PI * 2;
    let breathPhase = Math.random() * Math.PI * 2;
    let nextBlinkAt = performance.now() + 2400 + Math.random() * 2400;
    let blinkEndAt = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const {
        src: curSrc,
        stage: st,
        mood: md,
        wingMode: wm,
        expression: expr,
        size: sz,
      } = propsRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const pad = Math.round(sz * 0.12);
      const cssW = sz + pad * 2;
      const cssH = sz + pad * 2;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const imgEntry = imgRef.current;
      const img =
        (imgEntry && imgEntry.src === curSrc ? imgEntry.img : null) ??
        IMAGE_CACHE.get(curSrc) ??
        null;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      if (!img || !img.complete || img.naturalWidth === 0) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const W = img.naturalWidth;
      const H = img.naturalHeight;

      // Determine active facial expression (natural periodic blink when default)
      let activeExpr: PetExpression = expr;
      if (!reducedMotion && expr === "default" && md !== "sick") {
        if (now >= nextBlinkAt) {
          blinkEndAt = now + 145;
          nextBlinkAt = now + 2800 + Math.random() * 3200;
        }
        if (now < blinkEndAt) {
          activeExpr = "blink";
        }
      }

      if (reducedMotion) {
        ctx.drawImage(img, 0, 0, W, H, pad, pad, sz, sz);
        drawFacialOverlay(
          ctx,
          st,
          md,
          activeExpr,
          (sx, sy) => [pad + (sx / 320) * sz, pad + (sy / 320) * sz],
          sz / 320,
          0,
        );
        return;
      }

      const params = getWingParams(wm, md);
      phase += dt * params.freq;
      breathPhase += dt * 2.6;

      const rawFlap =
        Math.sin(phase) * 0.82 + Math.sin(phase * 2 - 0.5) * 0.18;
      const breath = Math.sin(breathPhase) * params.breathAmp;

      if (st === 1) {
        const sproutSplit = 0.31;
        const leafSplit = 0.78;
        const sproutSway =
          Math.sin(phase * 0.45) * (wm === "frantic" ? 6.5 : 3.2);
        const sproutBob = Math.cos(phase * 0.9) * 1.4;

        // 1. Bottom calyx leaves
        const syLeaf = Math.round(H * leafSplit);
        const dyLeaf = pad + sz * leafSplit;
        ctx.drawImage(
          img,
          0,
          syLeaf,
          W,
          H - syLeaf,
          pad,
          dyLeaf,
          sz,
          sz * (1 - leafSplit),
        );

        // 2. Middle flower bud body
        const syMid = Math.round(H * sproutSplit);
        const shMid = syLeaf - syMid;
        const scaleX = 1 + breath * 0.9;
        const scaleY = 1 - breath * 1.1;
        const midW = sz * scaleX;
        const midH = sz * (leafSplit - sproutSplit) * scaleY;
        const midX = pad + (sz - midW) / 2;
        const midY = dyLeaf - midH + 0.5;
        ctx.drawImage(img, 0, syMid, W, shMid, midX, midY, midW, midH);

        // 3. Top curly sprout
        const topH = sz * sproutSplit;
        ctx.save();
        ctx.translate(pad + sz / 2, midY + 1);
        ctx.rotate((sproutSway * Math.PI) / 180);
        ctx.drawImage(
          img,
          0,
          0,
          W,
          syMid + 2,
          -sz / 2,
          -topH + sproutBob,
          sz,
          topH + 1,
        );
        ctx.restore();

        // Map facial coordinates into middle bud section
        const mapStage1 = (sx: number, sy: number): [number, number] => {
          const u = sx / 320;
          const vMid = (sy / 320 - sproutSplit) / (leafSplit - sproutSplit);
          return [midX + u * midW, midY + vMid * midH];
        };
        drawFacialOverlay(
          ctx,
          st,
          md,
          activeExpr,
          mapStage1,
          (sz / 320) * scaleX,
          breathPhase,
        );
      } else {
        const layered = getLayeredSprite(img, curSrc, st, md);
        const breathScaleY = 1 + breath;
        const breathScaleX = 1 - breath * 0.5;
        const bodyDstW = sz * breathScaleX;
        const bodyDstH = sz * breathScaleY;
        const bodyDstX = pad + (sz - bodyDstW) / 2;
        const bodyDstY = pad + (sz - bodyDstH);

        if (layered) {
          const scale = sz / W;
          const leftRootSrc = Math.round(W * 0.36);
          const rightRootSrc = W - leftRootSrc;
          const slices = 8;

          // Pass 1 (Back): Flap ONLY the isolated wing layer behind the body
          const drawWingSide = (dir: -1 | 1) => {
            const rootSrc = dir === -1 ? leftRootSrc : rightRootSrc;
            const spanSrc = dir === -1 ? leftRootSrc : W - rightRootSrc;
            const sliceSrcW = spanSrc / slices;
            const foldFactor = 1 - (rawFlap + 1) * 0.5 * params.foldAmp;
            const rootDstX = pad + rootSrc * scale;

            for (let i = 0; i < slices; i += 1) {
              const sx =
                dir === -1
                  ? rootSrc - (i + 1) * sliceSrcW
                  : rootSrc + i * sliceSrcW;
              const u0 = i / slices;
              const u1 = (i + 1) / slices;
              const uMid = (u0 + u1) * 0.5;

              const mapX = (u: number) => {
                const compressed =
                  u * (1 - (1 - foldFactor) * (0.4 + 0.6 * u));
                return rootDstX + dir * compressed * (spanSrc * scale);
              };

              const xA = mapX(u0);
              const xB = mapX(u1);
              const dstX = Math.min(xA, xB);
              const dstW = Math.max(0.6, Math.abs(xB - xA) + 0.6);

              const lift =
                -rawFlap *
                params.liftAmp *
                (sz / 96) *
                Math.pow(uMid, 1.25);

              ctx.drawImage(
                layered.wingCanvas,
                sx,
                0,
                sliceSrcW + 0.5,
                H,
                dstX,
                bodyDstY + lift,
                dstW,
                bodyDstH,
              );
            }
          };

          drawWingSide(-1);
          drawWingSide(1);

          // Pass 2 (Front): Draw intact head + hair + twin-tails + arms + body as ONE unbroken piece
          ctx.drawImage(
            layered.bodyCanvas,
            0,
            0,
            W,
            H,
            bodyDstX,
            bodyDstY,
            bodyDstW,
            bodyDstH,
          );
        } else {
          ctx.drawImage(img, 0, 0, W, H, bodyDstX, bodyDstY, bodyDstW, bodyDstH);
        }

        const mapWinged = (sx: number, sy: number): [number, number] => [
          bodyDstX + (sx / 320) * bodyDstW,
          bodyDstY + (sy / 320) * bodyDstH,
        ];
        drawFacialOverlay(
          ctx,
          st,
          md,
          activeExpr,
          mapWinged,
          (sz / 320) * breathScaleX,
          breathPhase,
        );
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        cancelAnimationFrame(rafId);
      } else {
        lastTime = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const pad = Math.round(size * 0.12);
  const cssSize = size + pad * 2;

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={alt}
      style={{
        width: cssSize,
        height: cssSize,
        margin: -pad,
      }}
      className={`pointer-events-none block drop-shadow-[0_6px_12px_rgba(20,25,31,0.16)] ${className}`}
    />
  );
}

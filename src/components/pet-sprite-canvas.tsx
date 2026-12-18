"use client";

import { useEffect, useRef } from "react";
import type { PetMood, PetStageNum } from "@/lib/pet-shared";

export type WingActivityMode =
  | "idle"
  | "excited"
  | "frantic"
  | "tired"
  | "sick";

interface PetSpriteCanvasProps {
  src: string;
  alt: string;
  stage: PetStageNum;
  mood: PetMood;
  wingMode: WingActivityMode;
  size: number;
  className?: string;
}

const IMAGE_CACHE = new Map<string, HTMLImageElement>();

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

/**
 * 2D Live-style sprite renderer:
 * - Stage 2/3/4: Smoothly animates the left & right fairy wings (foreshortening + vertical arc)
 *   around the shoulder pivot while keeping the face & body crisp and undistorted.
 * - Stage 1: Smoothly wiggles the top sprout leaf & breathes the flower bud.
 */
export function PetSpriteCanvas({
  src,
  alt,
  stage,
  mood,
  wingMode,
  size,
  className = "",
}: PetSpriteCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const propsRef = useRef({ stage, mood, wingMode, size });
  propsRef.current = { stage, mood, wingMode, size };

  useEffect(() => {
    let cancelled = false;
    loadCachedImage(src)
      .then((img) => {
        if (!cancelled) {
          imgRef.current = img;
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

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const { stage: st, mood: md, wingMode: wm, size: sz } = propsRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      // Extra horizontal/vertical padding so flapping wing tips never clip
      const pad = Math.round(sz * 0.12);
      const cssW = sz + pad * 2;
      const cssH = sz + pad * 2;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const img = imgRef.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      if (!img || !img.complete || img.naturalWidth === 0) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const W = img.naturalWidth;
      const H = img.naturalHeight;

      if (reducedMotion) {
        ctx.drawImage(img, 0, 0, W, H, pad, pad, sz, sz);
        return;
      }

      const params = getWingParams(wm, md);
      phase += dt * params.freq;
      breathPhase += dt * 2.6;

      // Natural fairy wing rhythm: slight harmonic overtone makes flapping look organic
      const rawFlap =
        Math.sin(phase) * 0.82 + Math.sin(phase * 2 - 0.5) * 0.18;
      const breath = Math.sin(breathPhase) * params.breathAmp;

      if (st === 1) {
        // Stage 1 (Flower bud): top sprout sways playfully, bud gently breathes
        const sproutSplit = 0.31;
        const leafSplit = 0.78;
        const sproutSway = Math.sin(phase * 0.45) * (wm === "frantic" ? 6.5 : 3.2);
        const sproutBob = Math.cos(phase * 0.9) * 1.4;

        // 1. Bottom calyx leaves (anchored)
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

        // 2. Middle flower bud body (breathing squash & stretch)
        const syMid = Math.round(H * sproutSplit);
        const shMid = syLeaf - syMid;
        const scaleX = 1 + breath * 0.9;
        const scaleY = 1 - breath * 1.1;
        const midW = sz * scaleX;
        const midH = sz * (leafSplit - sproutSplit) * scaleY;
        const midX = pad + (sz - midW) / 2;
        const midY = dyLeaf - midH + 0.5;
        ctx.drawImage(img, 0, syMid, W, shMid, midX, midY, midW, midH);

        // 3. Top curly sprout (pivoted sway)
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
      } else {
        // Stage 2, 3, 4: Symmetrical fairy wing flapping!
        // Root x-boundaries tuned per stage so face, hands, and body stay 100% crisp
        const leftRootRatio = st === 2 ? 0.29 : st === 3 ? 0.27 : 0.25;
        const rightRootRatio = 1 - leftRootRatio;
        // Upper hair protection line (Stage 4 pigtails extend outward near top)
        const hairSplitRatio = st === 4 ? 0.43 : st === 3 ? 0.34 : 0.46;

        const leftRootSrc = Math.round(W * leftRootRatio);
        const rightRootSrc = Math.round(W * rightRootRatio);
        const hairSplitSrc = Math.round(H * hairSplitRatio);

        const breathScaleY = 1 + breath;
        const breathScaleX = 1 - breath * 0.5;
        const bodyDstH = sz * breathScaleY;
        const bodyDstY = pad + (sz - bodyDstH);
        const scale = sz / W;

        const slices = 7;

        // Helper to draw flapping wing strips on left (-1) or right (+1)
        const drawWingSide = (dir: -1 | 1) => {
          const rootSrc = dir === -1 ? leftRootSrc : rightRootSrc;
          const spanSrc = dir === -1 ? leftRootSrc : W - rightRootSrc;
          const sliceSrcW = spanSrc / slices;

          // Wing fold: compress horizontally toward the root when rawFlap is positive
          const foldFactor = 1 - ((rawFlap + 1) * 0.5) * params.foldAmp;
          const rootDstX = pad + rootSrc * scale;
          const wingTopSrc = hairSplitSrc;
          const wingSrcH = H - wingTopSrc;
          const wingDstY = bodyDstY + (wingTopSrc / H) * bodyDstH;
          const wingDstH = (wingSrcH / H) * bodyDstH;

          for (let i = 0; i < slices; i += 1) {
            const sx =
              dir === -1
                ? rootSrc - (i + 1) * sliceSrcW
                : rootSrc + i * sliceSrcW;
            // Normalized distance from shoulder root (0) to outer wing tip (1)
            const u0 = i / slices;
            const u1 = (i + 1) / slices;
            const uMid = (u0 + u1) * 0.5;

            // Smooth nonlinear fold so wing curves gracefully
            const mapX = (u: number) => {
              const compressed = u * (1 - (1 - foldFactor) * (0.45 + 0.55 * u));
              return rootDstX + dir * compressed * (spanSrc * scale);
            };

            const xA = mapX(u0);
            const xB = mapX(u1);
            const dstX = Math.min(xA, xB);
            const dstW = Math.max(0.6, Math.abs(xB - xA) + 0.55);

            // Vertical wing arc (outer tip sweeps up and down smoothly)
            const lift = -rawFlap * params.liftAmp * (sz / 96) * Math.pow(uMid, 1.25);

            ctx.drawImage(
              img,
              sx,
              wingTopSrc,
              sliceSrcW + 0.5,
              wingSrcH,
              dstX,
              wingDstY + lift,
              dstW,
              wingDstH,
            );
          }

          // Upper region outside root (pigtails / hair tips): gentle wind sway synced to wings
          if (hairSplitSrc > 0) {
            const hairSwayX = dir * rawFlap * 1.4 * (sz / 96);
            const hairSwayY = -rawFlap * 1.1 * (sz / 96);
            const sxHair = dir === -1 ? 0 : rightRootSrc;
            const swHair = spanSrc;
            const dxHair =
              dir === -1
                ? pad + hairSwayX
                : pad + rightRootSrc * scale + hairSwayX;
            ctx.drawImage(
              img,
              sxHair,
              0,
              swHair,
              hairSplitSrc + 1,
              dxHair,
              bodyDstY + hairSwayY,
              swHair * scale + 0.5,
              (hairSplitSrc / H) * bodyDstH + 0.8,
            );
          }
        };

        // Draw wings first, then crisp center body on top
        drawWingSide(-1);
        drawWingSide(1);

        const centerSrcW = rightRootSrc - leftRootSrc;
        const centerDstW = centerSrcW * scale * breathScaleX;
        const centerDstX = pad + sz / 2 - centerDstW / 2;
        ctx.drawImage(
          img,
          leftRootSrc - 1,
          0,
          centerSrcW + 2,
          H,
          centerDstX - 0.5,
          bodyDstY,
          centerDstW + 1,
          bodyDstH,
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
      className={`pointer-events-none block drop-shadow-[0_6px_12px_rgba(30,100,190,0.24)] ${className}`}
    />
  );
}

"use client";

import { useEffect, useRef } from "react";
import { OceanEngine, type OceanOptions } from "./engine";
import type { SharkSpec } from "./world";

/** Glyphs come from the canvas's font-family, so give it (or a parent) a monospace font. */
export function AsciiOcean({
  className,
  sharks,
  options,
}: {
  className?: string;
  sharks?: SharkSpec[];
  options?: OceanOptions;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new OceanEngine(canvas, sharks, options);
    return () => engine.destroy();
    // The roster is fixed for the life of the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={`ascii-ocean ${className ?? ""}`} />;
}

/** Full-bleed background ASCII ocean that syncs with the site's light/dark `.dark` class. */
export function AsciiOceanBackground({
  className = "",
  sharks,
}: {
  className?: string;
  sharks?: SharkSpec[];
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const getTheme = () =>
      document.documentElement.classList.contains("dark") ? "dark" : "light";

    const engine = new OceanEngine(canvas, sharks, {
      theme: getTheme(),
      stage: "silhouette",
      fish: 24,
      pointer: true,
      clearCentre: false,
      contain: false,
    });

    const observer = new MutationObserver(() => {
      engine.renderer.setTheme(getTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => {
      observer.disconnect();
      engine.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full font-mono opacity-[0.14] blur-[2.5px] mix-blend-multiply dark:opacity-[0.18] dark:mix-blend-screen ${className}`}
    />
  );
}

import { useEffect, useRef } from "react";
import { drawTraces } from "../shared/graph";
import type { Frame } from "../shared/types";

/** The inputs graph. It redraws on every animation frame from the live buffer. With seconds = 0 the time shown follows the width of the graph. */
export function Graph({ frames, seconds }: { frames: React.RefObject<Frame[]>; seconds: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = ref.current;
      if (c) {
        const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
        if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
        const ctx = c.getContext("2d");
        if (ctx) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawTraces(ctx, w, h, frames.current ?? [], seconds > 0 ? seconds : Math.max(6, Math.min(40, Math.round(w / 26)))); }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [frames, seconds]);
  return <canvas ref={ref} />;
}

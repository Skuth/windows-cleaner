"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Follows `target` with a short ease-out, so a total that changes reads as counting rather than
 * jumping. With reduced motion the value lands on the next frame instead.
 */
export function useAnimatedNumber(target: number, options: { from?: number; duration?: number } = {}): number {
  const { from = target, duration = 420 } = options;
  const [value, setValue] = useState(from);
  const current = useRef(from);

  useEffect(() => {
    const start = current.current;
    if (start === target) return;
    const span = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : duration;
    const startedAt = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = span > 0 ? Math.min((now - startedAt) / span, 1) : 1;
      current.current = start + (target - start) * (1 - (1 - progress) ** 4);
      setValue(current.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return value;
}

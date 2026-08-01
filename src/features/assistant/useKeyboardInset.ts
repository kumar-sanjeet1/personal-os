import { useEffect, useState } from "react";

/**
 * Keyboard overlap (in px) at the bottom of the layout viewport, from the
 * VisualViewport API. Returns 0 on desktop and where the browser already shrank
 * the layout viewport (Android `interactive-widget=resizes-content`), so it
 * composes with that viewport meta without double-counting. This is the
 * cross-browser fallback that keeps the composer above the keyboard on iOS Safari.
 */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return;

    const update = () => {
      // How much of the layout viewport the keyboard (and any visual offset) covers.
      const overlap = window.innerHeight - (vv.height + vv.offsetTop);
      setInset(overlap > 1 ? Math.round(overlap) : 0);
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("orientationchange", update);
    window.addEventListener("pageshow", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("orientationchange", update);
      window.removeEventListener("pageshow", update);
    };
  }, []);

  return inset;
}

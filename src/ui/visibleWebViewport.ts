import { useEffect } from "react";

/** One owner of the actual visible PWA viewport. Never counteract pinch zoom. */
export function useVisibleWebViewport(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const root = document.documentElement;
    const visual = window.visualViewport;
    const keys = ["--ambu-viewport-top", "--ambu-viewport-left", "--ambu-viewport-height", "--ambu-viewport-width", "--ambu-viewport-bottom-cut"] as const;
    const sync = () => {
      if (visual && Math.abs(visual.scale - 1) >= 0.01) return;
      const height = visual?.height ?? window.innerHeight;
      const width = visual?.width ?? window.innerWidth;
      const top = Math.max(0, visual?.offsetTop ?? 0);
      const left = Math.max(0, visual?.offsetLeft ?? 0);
      if (!Number.isFinite(height) || !Number.isFinite(width) || height <= 0 || width <= 0) return;
      const bottomCut = Math.max(0, window.innerHeight - top - height);
      [top, left, height, width, bottomCut].forEach((value, i) => {
        root.style.setProperty(keys[i]!, value + "px");
      });
    };
    sync();
    window.addEventListener("resize", sync);
    window.addEventListener("pageshow", sync);
    visual?.addEventListener("resize", sync);
    visual?.addEventListener("scroll", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("pageshow", sync);
      visual?.removeEventListener("resize", sync);
      visual?.removeEventListener("scroll", sync);
      keys.forEach(key => root.style.removeProperty(key));
    };
  }, [enabled]);
}

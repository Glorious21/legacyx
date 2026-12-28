"use client";
import { useEffect } from "react";

/**
 * Fades each band in as it scrolls into view. Without JavaScript, or with reduced
 * motion, nothing is hidden in the first place.
 */
export function RevealOnScroll() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bands = [...document.querySelectorAll<HTMLElement>("main .band")];
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("shown");
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -10% 0px" });
    for (const band of bands) {
      // Anything already on screen stays as it is.
      if (band.getBoundingClientRect().top < innerHeight) continue;
      band.classList.add("reveal");
      observer.observe(band);
    }
    return () => observer.disconnect();
  }, []);
  return null;
}

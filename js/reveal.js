/** Scroll reveal — минимал fade-up анимация */
export function initReveal(root = document) {
  const nodes = root.querySelectorAll(".reveal-on-scroll:not(.is-revealed)");
  if (!nodes.length) return;

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    nodes.forEach((n) => n.classList.add("is-revealed"));
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("is-revealed");
        io.unobserve(e.target);
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
  );

  nodes.forEach((n) => io.observe(n));
}

import { setupPalette } from "./palette-preview.js?v=2";

const highlights = document.querySelector("#features");
const palette = highlights.querySelector(".palette-shot");
const videos = [...highlights.querySelectorAll("video[data-loop-src]")];
const updatePalette = setupPalette(palette.closest("article"));
const preference = matchMedia("(prefers-reduced-motion: reduce)");
const visible = new Set();
function updatePlayback() {
  const playing = !preference.matches;
  const enabled = playing && !document.hidden;
  highlights.dataset.motion = playing ? "playing" : "paused";
  updatePalette({ playing: enabled, visible: visible.has(palette) });

  for (const video of videos) {
    if (!enabled || !visible.has(video)) {
      if (video.hasAttribute("src")) video.pause();
      continue;
    }
    if (!video.hasAttribute("src")) video.src = video.dataset.loopSrc;
    if (video.paused) video.play().catch(() => {});
  }
}

if ("IntersectionObserver" in window) {
  const entries = new IntersectionObserver((changes) => {
    for (const entry of changes) {
      if (entry.isIntersecting) {
        visible.add(entry.target);
      } else {
        visible.delete(entry.target);
      }
    }
    updatePlayback();
  }, { threshold: .2 });
  for (const media of [palette, ...videos]) entries.observe(media);

  const revealThreshold = .35;
  const reveal = new IntersectionObserver((changes, observer) => {
    for (const entry of changes) {
      if (entry.intersectionRatio < revealThreshold) continue;
      entry.target.classList.replace("will-reveal", "did-reveal");
      observer.unobserve(entry.target);
    }
  }, { threshold: revealThreshold });
  for (const element of highlights.querySelectorAll("[data-reveal]")) {
    element.classList.add("will-reveal");
    reveal.observe(element);
  }

  preference.addEventListener("change", updatePlayback);
  document.addEventListener("visibilitychange", updatePlayback);
  updatePlayback();
}

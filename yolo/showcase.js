import { cameraBeats, features } from "./features.js?v=10";
import { loadSequence } from "./frame-sequence.js?v=10";

const section = document.querySelector("#showcase");
const stage = section.querySelector(".stage");
const frame = stage.querySelector(".stage-frame");
const canvas = document.querySelector("#frames");
const opening = document.querySelector("#opening");
const transport = document.querySelector("#transport");
const progress = document.querySelector("#progress");
const chapterList = document.querySelector("#chapters");
const stillPicker = document.querySelector("#still-picker");
const featureIndex = document.querySelector("#feature-index");
const featureList = document.querySelector("#feature-list");
const annotation = document.querySelector("#annotation");

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const narrow = matchMedia("(max-width: 750px)");
let scrollStops;
let sequence;
let activeFeature;
let activeChapter;
let edgeFade = 1;
let progressValue;
let travel = 1;
let stageTop = 0;
let stageHeight = 0;
let viewportHeight = 0;
let scrollFrame = 0;

function card(feature, className) {
  const item = document.createElement("article");
  item.className = className;
  item.style.setProperty("--cue", feature.color);
  const title = document.createElement("h3");
  title.textContent = feature.title;
  const description = document.createElement("p");
  description.textContent = feature.description;
  item.append(title, description);
  return item;
}

const cueFrameTime = ([start, end]) => start + Math.min(.4, (end - start) / 2);
const firstCueTime = ({ preview, windows }) => preview ?? cueFrameTime(windows[0]);
const landmarks = [...cameraBeats, ...features.flatMap((feature) =>
  [firstCueTime(feature), ...feature.windows.slice(1).map(cueFrameTime)])];
const chapters = [
  { label: "Desktop", start: 0, preview: 4.1 },
  { label: "Wallpaper", start: 29.5, preview: 33 },
  { label: "Tablet mode", start: 51, preview: 53.35 },
];
const chapterButtons = new Map();
const stillButtons = new Map();

// Blend speeds at chapter boundaries without adding lag to the scroll position.
function sourceTime(fraction) {
  const index = scrollStops.findIndex(({ at }) => at >= fraction);
  if (index <= 0) return scrollStops.at(index === 0 ? 0 : -1).time;
  const a = scrollStops[index - 1];
  const b = scrollStops[index];
  const span = b.at - a.at;
  const mix = (fraction - a.at) / span;
  const delta = b.time - a.time;
  return a.time + mix * (a.speed * span + mix *
    (3 * delta - (2 * a.speed + b.speed) * span + mix *
      ((a.speed + b.speed) * span - 2 * delta)));
}

function jumpTo(time) {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (sourceTime(middle) < time) low = middle;
    else high = middle;
  }
  window.scrollTo(0, stageTop + (low + high) / 2 * travel);
  syncScroll({ jump: true });
}

function addFeatureControls() {
  for (const chapter of chapters) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = chapter.label;
    button.addEventListener("click", () => jumpTo(chapter.preview));
    chapterList.append(button);
    chapterButtons.set(chapter, button);
  }
  for (const feature of features) {
    const time = firstCueTime(feature);
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = feature.title;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      sequence.show(time, { jump: true });
    });
    stillPicker.append(button);
    stillButtons.set(feature, button);
  }
}

function showCard(time) {
  const current = chapters.findLast(({ start }) => time >= start);
  if (current !== activeChapter) {
    chapterButtons.get(activeChapter)?.removeAttribute("aria-current");
    chapterButtons.get(current)?.setAttribute("aria-current", "true");
    activeChapter = current;
  }
  const feature = features.find(({ windows }) =>
    windows.some(([start, end]) => time >= start && time < end));
  if (feature === activeFeature) return;
  stillButtons.get(activeFeature)?.setAttribute("aria-pressed", "false");
  activeFeature = feature;
  stage.classList.toggle("has-touch-card", Boolean(feature?.chapter));
  annotation.replaceChildren();
  if (feature) {
    annotation.append(card(feature, "callout"));
    stillButtons.get(feature).setAttribute("aria-pressed", "true");
  }
}

function measure() {
  viewportHeight = document.documentElement.clientHeight;
  travel = Math.round(Math.max(viewportHeight * (narrow.matches ? 8 : 8.5), 5600));
  stageTop = section.getBoundingClientRect().top + window.scrollY;
  section.style.setProperty("--travel", `${travel}px`);
  stageHeight = stage.offsetHeight;
}

function syncScroll({ jump = false } = {}) {
  if (!sequence || motion.matches) return;
  const offset = window.scrollY - stageTop;
  // The section can start on a fractional pixel even when scrollY is rounded.
  const fraction = offset >= travel - .5 ? 1 : Math.max(0, offset / travel);
  if (progressValue !== fraction) {
    progressValue = fraction;
    progress.style.setProperty("--progress", fraction);
    progress.setAttribute("aria-valuenow", Math.round(fraction * 100));
  }
  const visible = offset > -viewportHeight && offset < travel + stageHeight;
  sequence.show(sourceTime(fraction), { jump, visible, immediate: true });
}

function setMotion() {
  if (!sequence) return;
  const previousOffset = window.scrollY - stageTop;
  const wasPinned = section.classList.contains("is-scrubbing");
  stillPicker.hidden = !motion.matches;
  transport.hidden = motion.matches;
  section.classList.toggle("is-scrubbing", !motion.matches);
  measure();
  if (!motion.matches) {
    syncScroll();
    return;
  }
  const firstCue = firstCueTime(features[0]);
  const lastDisplayedTime = Number(canvas.dataset.time);
  sequence.show(wasPinned && activeFeature ? lastDisplayedTime : firstCue, { jump: true });
  if (wasPinned && previousOffset >= 0 && previousOffset <= travel) window.scrollTo(0, stageTop);
}

window.addEventListener("scroll", () => {
  if (scrollFrame) return;
  scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    syncScroll();
  });
}, { passive: true });
window.addEventListener("resize", () => { measure(); syncScroll(); });
window.addEventListener("pageshow", () => { measure(); syncScroll(); });
document.fonts.ready.then(() => { measure(); syncScroll(); });
motion.addEventListener("change", setMotion);

function showFeatureIndex() {
  if (!featureIndex.hidden) return;
  if (!featureList.childElementCount) {
    for (const feature of features) featureList.append(card(feature, "feature-item"));
  }
  featureIndex.hidden = false;
}

async function start() {
  try {
    sequence = await loadSequence(canvas, (seconds, exact) => {
      // Feather the studio floor as the camera enters and leaves the wide shots.
      const fade = Math.min(1, Math.max(0, (2.9 - seconds) / .8, (seconds - 52.5) / .65));
      if (fade !== edgeFade) {
        frame.style.setProperty("--edge-fade", fade);
        edgeFade = fade;
      }
      canvas.dataset.time = seconds.toFixed(3);
      canvas.dataset.quality = exact ? "frame" : "nearby";
      canvas.hidden = false;
      opening.hidden = true;
      featureIndex.hidden = true;
      showCard(seconds);
    }, { landmarks, onUnavailable: showFeatureIndex });
    const { count, fps } = sequence.manifest;
    const duration = (count - 1) / fps;
    const stops = [
      [0, 0], [.09, 8], [.19, 29.5], [.40, 46.75], [.46, 51],
      [.64, 57.5], [.81, 68.375], [.96, 82.333], [1, duration],
    ];
    const speeds = stops.slice(1).map(([at, time], index) =>
      (time - stops[index][1]) / (at - stops[index][0]));
    scrollStops = stops.map(([at, time], index) => {
      const before = speeds[Math.max(0, index - 1)];
      const after = speeds[Math.min(speeds.length - 1, index)];
      return { at, time, speed: 2 * before * after / (before + after) };
    });
    addFeatureControls();
    setMotion();
  } catch {
    showFeatureIndex();
  }
}

start();

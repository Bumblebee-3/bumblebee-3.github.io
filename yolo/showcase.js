import { cameraBeats, features } from "./features.js?v=6";
import { loadSequence } from "./frame-sequence.js?v=6";

const section = document.querySelector("#showcase");
const stage = section.querySelector(".stage");
const canvas = document.querySelector("#frames");
const opening = document.querySelector("#opening");
const ambient = document.querySelector("#ambient");
const ambientContext = ambient.getContext("2d", { alpha: false });
if (ambientContext) {
  ambientContext.filter = "blur(2px) brightness(.36) saturate(.85)";
  ambientContext.globalCompositeOperation = "copy";
}
const transport = document.querySelector("#transport");
const progress = document.querySelector("#progress");
const markerList = document.querySelector("#markers");
const stillPicker = document.querySelector("#still-picker");
const featureIndex = document.querySelector("#feature-index");
const featureList = document.querySelector("#feature-list");
const annotation = document.querySelector("#annotation");
const instructions = document.querySelector("#instructions");

const duration = 61.883333;
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const narrow = matchMedia("(max-width: 750px)");
let sequence;
let activeFeature;
let progressValue;
let travel = 1;
let stageTop = 0;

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
const landmarks = [...cameraBeats, ...features.flatMap(({ windows }) => windows.map(cueFrameTime))];
const markers = new Map();
const stillButtons = new Map();
for (const feature of features) {
  const time = cueFrameTime(feature.windows[0]);
  const marker = document.createElement("button");
  marker.type = "button";
  marker.className = "marker";
  marker.title = feature.title;
  marker.setAttribute("aria-label", `Jump to ${feature.title}`);
  marker.style.setProperty("--at", `${time / duration * 100}%`);
  marker.style.setProperty("--cue", feature.color);
  marker.addEventListener("click", () => {
    window.scrollTo(0, stageTop + time / duration * travel);
    syncScroll({ jump: true });
  });
  markerList.append(marker);
  markers.set(feature, marker);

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

function showCard(time) {
  const feature = features.find(({ windows }) =>
    windows.some(([start, end]) => time >= start && time < end));
  if (feature === activeFeature) return;
  markers.get(activeFeature)?.removeAttribute("aria-current");
  stillButtons.get(activeFeature)?.setAttribute("aria-pressed", "false");
  activeFeature = feature;
  annotation.replaceChildren();
  if (feature) {
    annotation.append(card(feature, "callout"));
    markers.get(feature).setAttribute("aria-current", "true");
    stillButtons.get(feature).setAttribute("aria-pressed", "true");
  }
}

function measure() {
  const viewport = document.documentElement.clientHeight;
  travel = Math.round(Math.max(viewport * (narrow.matches ? 7 : 8.5), narrow.matches ? 4600 : 6100));
  stageTop = section.getBoundingClientRect().top + window.scrollY;
  section.style.setProperty("--travel", `${travel}px`);
}

function syncScroll({ jump = false } = {}) {
  if (!sequence || motion.matches) return;
  const fraction = Math.max(0, Math.min(1, (window.scrollY - stageTop) / travel));
  if (progressValue !== fraction) {
    progressValue = fraction;
    progress.style.setProperty("--progress", fraction);
    progress.setAttribute("aria-valuenow", Math.round(fraction * 100));
  }
  const { top, bottom } = stage.getBoundingClientRect();
  const visible = bottom > 0 && top < window.innerHeight;
  sequence.show(fraction * duration, { jump, visible });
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
  const firstCue = cueFrameTime(features[0].windows[0]);
  const lastDisplayedTime = Number(canvas.dataset.time);
  sequence.show(wasPinned && activeFeature ? lastDisplayedTime : firstCue, { jump: true });
  if (wasPinned && previousOffset >= 0 && previousOffset <= travel) window.scrollTo(0, stageTop);
}

window.addEventListener("scroll", () => syncScroll(), { passive: true });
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
    sequence = await loadSequence(canvas, (seconds, exact, bitmap) => {
      ambientContext?.drawImage(bitmap, 0, 0, ambient.width, ambient.height);
      canvas.dataset.time = seconds.toFixed(3);
      canvas.dataset.quality = exact ? "frame" : "nearby";
      canvas.hidden = false;
      ambient.hidden = !ambientContext;
      opening.hidden = true;
      featureIndex.hidden = true;
      instructions.hidden = seconds > 2.25 || motion.matches;
      showCard(seconds);
    }, { landmarks, onUnavailable: showFeatureIndex });
    setMotion();
  } catch {
    showFeatureIndex();
  }
}

start();

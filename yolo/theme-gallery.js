const screens = [
  ["desktop", "Desktop"],
  ["wallpaper", "Wallpaper picker"],
  ["app-picker", "Application picker"],
  ["control-center", "Control Center"],
  ["overview", "Workspace overview"],
  ["notifications", "Notification center"],
  ["lock-screen", "Lock screen"],
  ["login-screen", "Login screen"],
  ["power-menu", "Power menu"],
];

const gallery = document.querySelector("#theme-viewer");
const title = gallery.querySelector("#viewer-title");
const mode = gallery.querySelector("#viewer-mode");
const image = gallery.querySelector("#viewer-image");
const status = gallery.querySelector("#viewer-status");
const caption = gallery.querySelector("#viewer-caption");
const thumbnails = gallery.querySelector("#viewer-thumbnails");
const closeButton = gallery.querySelector("#viewer-close");
let opener;
let current;

function select(index) {
  current = (index + screens.length) % screens.length;
  const [slug, name] = screens[current];
  const button = thumbnails.children[current];
  for (const thumbnail of thumbnails.children) {
    thumbnail.setAttribute("aria-pressed", String(thumbnail === button));
  }
  if (button.offsetLeft < thumbnails.scrollLeft ||
      button.offsetLeft + button.offsetWidth > thumbnails.scrollLeft + thumbnails.clientWidth) {
    thumbnails.scrollLeft = button.offsetLeft - (thumbnails.clientWidth - button.offsetWidth) / 2;
  }

  caption.textContent = name;
  image.alt = `${title.textContent} — ${name}`;
  image.hidden = true;
  status.hidden = false;
  status.textContent = "Loading screenshot…";
  image.src = slug === "desktop" ? opener.querySelector("img").src : asset(slug);
  if (image.complete && image.naturalWidth) showImage();
}

function asset(filename) {
  return `./assets/guide/themes/${opener.dataset.theme}/${filename}.webp`;
}

function showImage() {
  if (!gallery.open) return;
  image.hidden = false;
  status.hidden = true;
}

function open(button) {
  opener = button;
  const [theme, variant] = opener.closest("figure").querySelector("figcaption").children;
  title.textContent = theme.textContent;
  mode.textContent = variant.textContent;
  thumbnails.replaceChildren(...screens.map(([slug, name], index) => {
    const thumb = document.createElement("button");
    thumb.type = "button";
    thumb.className = "viewer-thumb";
    thumb.title = name;
    thumb.setAttribute("aria-label", name);
    const preview = document.createElement("img");
    preview.alt = "";
    preview.width = 240;
    preview.height = 150;
    preview.src = asset(`${slug}-thumb`);
    thumb.append(preview);
    thumb.addEventListener("click", () => select(index));
    return thumb;
  }));
  gallery.showModal();
  thumbnails.scrollLeft = 0;
  select(0);
}

image.addEventListener("load", showImage);
image.addEventListener("error", () => {
  if (!gallery.open) return;
  status.textContent = "Couldn’t load this screenshot.";
});
closeButton.addEventListener("click", () => gallery.close());
gallery.querySelector("#viewer-previous").addEventListener("click", () => select(current - 1));
gallery.querySelector("#viewer-next").addEventListener("click", () => select(current + 1));
gallery.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  select(current + (event.key === "ArrowLeft" ? -1 : 1));
});
gallery.addEventListener("click", (event) => {
  if (event.target !== gallery) return;
  const { top, right, bottom, left } = gallery.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
    gallery.close();
  }
});
gallery.addEventListener("close", () => {
  image.removeAttribute("src");
  opener?.focus({ preventScroll: true });
});

for (const button of document.querySelectorAll(".theme-open")) {
  button.addEventListener("click", () => open(button));
}

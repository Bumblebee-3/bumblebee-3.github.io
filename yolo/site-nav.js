const toggle = document.querySelector("#nav-toggle");
const navigation = document.querySelector("#site-nav");
const header = toggle.closest("header");

function setExpanded(expanded) {
  toggle.setAttribute("aria-expanded", String(expanded));
}

toggle.hidden = false;
toggle.addEventListener("click", () => setExpanded(toggle.getAttribute("aria-expanded") !== "true"));
navigation.addEventListener("click", (event) => {
  if (event.target.closest("a")) setExpanded(false);
});
document.addEventListener("pointerdown", (event) => {
  if (!header.contains(event.target)) setExpanded(false);
});
header.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || toggle.getAttribute("aria-expanded") !== "true" ||
      !toggle.getClientRects().length) return;
  setExpanded(false);
  toggle.focus();
});

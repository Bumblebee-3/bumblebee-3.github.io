const status = document.querySelector("#copy-status");

for (const button of document.querySelectorAll("[data-copy]")) {
  if (!navigator.clipboard?.writeText) break;
  button.hidden = false;
  let feedback;
  button.addEventListener("click", async () => {
    const code = document.getElementById(button.dataset.copy);
    clearTimeout(feedback);
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = "Copied";
      status.textContent = "Commands copied to the clipboard.";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = "Selected";
      status.textContent = "Commands selected. Use your copy shortcut.";
    }
    feedback = setTimeout(() => {
      button.textContent = "Copy";
      status.textContent = "";
    }, 2200);
  });
}

const rail = document.querySelector("#theme-rail");
const railControls = document.querySelector(".theme-scroll-controls");
const railButtons = [...railControls.querySelectorAll("button")];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

function updateRailControls() {
  const end = rail.scrollWidth - rail.clientWidth;
  railButtons[0].setAttribute("aria-disabled", rail.scrollLeft < 2);
  railButtons[1].setAttribute("aria-disabled", rail.scrollLeft >= end - 2);
}

for (const button of railButtons) {
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-disabled") === "true") return;
    const positions = [...rail.children].map((card) => card.offsetLeft - rail.firstElementChild.offsetLeft);
    const position = button.dataset.themeScroll === "1"
      ? positions.find((offset) => offset > rail.scrollLeft + 2)
      : positions.findLast((offset) => offset < rail.scrollLeft - 2);
    rail.scrollTo({ left: position ?? 0, behavior: reduced.matches ? "auto" : "smooth" });
  });
}

railControls.hidden = false;
rail.addEventListener("scroll", updateRailControls, { passive: true });
window.addEventListener("resize", updateRailControls);
updateRailControls();

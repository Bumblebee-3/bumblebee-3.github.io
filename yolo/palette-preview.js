export function setupPalette(scene) {
  const figure = scene.querySelector(".palette-shot");
  const controls = scene.querySelector(".palette-controls");
  const buttons = [...controls.querySelectorAll("button")];
  const images = new Map([[buttons[0], figure.querySelector("img")]]);
  let current = 0;
  let request = 0;
  let timer;
  let manual = false;

  async function select(index) {
    const serial = ++request;
    const button = buttons[index];
    let image = images.get(button);
    if (!image) {
      image = new Image(1200, 750);
      image.alt = `The YOLO desktop in the ${button.textContent} theme`;
      image.setAttribute("aria-hidden", "true");
      image.src = `./assets/guide/${button.dataset.wallpaper}.webp`;
      figure.append(image);
      images.set(button, image);
    }

    try {
      await image.decode();
    } catch {
      image.remove();
      images.delete(button);
      return;
    }

    if (serial !== request) return;
    current = index;
    for (const option of buttons) {
      const selected = option === button;
      option.setAttribute("aria-pressed", selected);
      const screenshot = images.get(option);
      screenshot?.classList.toggle("is-current", selected);
      screenshot?.setAttribute("aria-hidden", !selected);
    }
  }

  buttons.forEach((button, index) => button.addEventListener("click", () => {
    manual = true;
    clearInterval(timer);
    timer = undefined;
    void select(index);
  }));

  controls.hidden = false;
  return ({ playing, visible }) => {
    if (!visible) manual = false;
    if (!playing || !visible || manual) {
      if (timer !== undefined) request++;
      clearInterval(timer);
      timer = undefined;
      return;
    }
    timer ??= setInterval(() => { void select((current + 1) % buttons.length); }, 1900);
  };
}

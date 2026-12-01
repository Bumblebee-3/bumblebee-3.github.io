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

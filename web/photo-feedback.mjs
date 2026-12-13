import { el } from "./elements.mjs";
import { drawLegend, hasLegend } from "./legends.mjs";

export function prepareFeedback() {
  const photo = el("scene");
  if (!photo.complete || !photo.naturalWidth) return;
  for (const button of document.querySelectorAll(
    "#keyboard button,#consoleKeys button:not([hidden]),#dials button",
  )) {
    const x = (parseFloat(button.style.left) * photo.naturalWidth) / 100;
    const y = (parseFloat(button.style.top) * photo.naturalHeight) / 100;
    const w = (parseFloat(button.style.width) * photo.naturalWidth) / 100;
    const h = (parseFloat(button.style.height) * photo.naturalHeight) / 100;
    if (!(w > 0 && h > 0)) continue;
    const cell = document.createElement("canvas");
    const key = Boolean(button.dataset.surface);
    const printed = key && el("stage").dataset.scene.startsWith("800-") && hasLegend(button);
    const scale = printed ? 4 : 1;
    cell.width = key ? Math.round(w) * scale : Math.ceil(w);
    cell.height = key ? Math.round(h) * scale : Math.ceil(h);
    const ctx = cell.getContext("2d");
    // Blur the narrow sample horizontally so seams from the previous
    // row cannot extend down into the exposed socket.
    if (key) {
      const lip = document.createElement("canvas");
      lip.width = Math.max(1, Math.round(cell.width / 10));
      lip.height = 2;
      const sample = lip.getContext("2d");
      sample.imageSmoothingQuality = "high";
      sample.drawImage(photo, x, y - 2, w, 2, 0, 0, lip.width, 2);
      button.style.setProperty("--well", "url(" + lip.toDataURL() + ")");
    }
    ctx.drawImage(photo, x, y, w, h, 0, 0, cell.width, cell.height);
    if (printed) {
      ctx.scale(scale, scale);
      drawLegend(ctx, button.textContent, cell.width / scale, cell.height / scale);
      button.style.background = "var(--feedback) center / 100% 100% no-repeat";
    }
    button.style.setProperty("--feedback", "url(" + cell.toDataURL() + ")");
  }
}

export function showKeyTravel(key) {
  key.classList.add("pressedPhoto");
  clearTimeout(key.releaseTimer);
  key.releaseTimer = setTimeout(() => key.classList.remove("pressedPhoto"), 80);
}

document.addEventListener("pointerdown", (event) => {
  const key = event.target.closest("#keyboard button,#consoleKeys button");
  if (key) showKeyTravel(key);
});

export function knobAngle(input) {
  for (const dial of el("dials").children)
    if (dial.dataset.control === input.id) {
      const fraction =
        (input.value - input.defaultValue) / (input.max - input.min);
      dial.style.setProperty("--angle", fraction * 240 + "deg");
      dial.style.setProperty("--travel", fraction * 35 + "%");
    }
}

document.addEventListener("input", (e) => {
  if (e.target.type === "range") knobAngle(e.target);
});

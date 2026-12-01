import { el } from "./elements.mjs";

// Reuse the exact pixels under each key. A pressed cap travels down into its
// original well while the surrounding case and neighbouring keys stay still.

// Crop feedback from the active photograph so both keyboard views share the same key face.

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
    cell.width = Math.ceil(w);
    cell.height = Math.ceil(h);
    const ctx = cell.getContext("2d");

    // Fill only the central top face. Transparent edge pixels preserve the photographed bevel.
    if (!button.dataset.control) {
      const vertices = button.style.clipPath.match(/[-.\d]+/g).map(Number);
      ctx.beginPath();
      for (let i = 0; i < vertices.length; i += 2) {
        const px = w * (0.07 + (0.86 * vertices[i]) / 100);
        const py = h * (0.07 + (0.74 * vertices[i + 1]) / 100);
        if (!i) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.clip();
    }
    ctx.drawImage(photo, x, y, w, h, 0, 0, cell.width, cell.height);
    if (!button.dataset.control) {
      const travel = Math.max(1, Math.round(h * 0.13));
      ctx.fillStyle = "rgba(15,11,9,.70)";
      ctx.fillRect(0, 0, w, h);
      ctx.filter = "brightness(.85)";
      ctx.drawImage(photo, x, y, w, h, 0, travel, w, h - travel);
    }
    button.style.setProperty("--feedback", "url(" + cell.toDataURL() + ")");
  }
}

document.addEventListener("pointerdown", (e) => {
  const key = e.target.closest("#keyboard button,#consoleKeys button");
  if (key) {
    key.classList.add("pressedPhoto");
    clearTimeout(key.releaseTimer);
    key.releaseTimer = setTimeout(
      () => key.classList.remove("pressedPhoto"),
      120,
    );
  }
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

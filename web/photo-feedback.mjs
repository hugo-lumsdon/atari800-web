import { el } from "./elements.mjs";

// Bend the photographed top surface down towards its front bevel.
// Travel goes to zero at the bevel, so the legend moves once and the case stays still.
function pressFace(context, width, height, consoleTop) {
  const original = context.getImageData(0, 0, width, height);
  const pressed = context.createImageData(width, height);
  const faceHeight = consoleTop ? 1 : 0.67;
  for (let y = 0; y < height; y++) {
    const vertical = (y + 0.5) / height;
    const depth = Math.max(
      0,
      Math.sin(Math.PI * Math.min(1, vertical / faceHeight)),
    );
    for (let x = 0; x < width; x++) {
      const horizontal = (x + 0.5) / width;
      const edge = Math.min(horizontal, 1 - horizontal);
      const weight = depth * Math.max(0, Math.min(1, (edge - 0.06) / 0.12));
      if (weight < 0.02 || vertical > faceHeight) continue;
      const sourceY = Math.max(0, y - Math.min(7, height * 0.23) * weight);
      const row = Math.floor(sourceY);
      const blend = sourceY - row;
      const offset = (y * width + x) * 4;
      const first = (row * width + x) * 4;
      const next = (Math.min(height - 1, row + 1) * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        pressed.data[offset + channel] =
          (original.data[first + channel] * (1 - blend) +
            original.data[next + channel] * blend) *
          (1 - 0.23 * weight);
      }
      pressed.data[offset + 3] = Math.round(255 * Math.min(1, weight * 2));
    }
  }
  context.putImageData(pressed, 0, 0);
}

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

    ctx.drawImage(photo, x, y, w, h, 0, 0, cell.width, cell.height);
    if (!button.dataset.control)
      pressFace(
        ctx,
        cell.width,
        cell.height,
        button.dataset.bit && el("stage").dataset.scene.startsWith("130xe-"),
      );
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
      200,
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

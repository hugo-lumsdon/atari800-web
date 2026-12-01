import { el } from "./elements.mjs";

// Extract the entire photographed cap, including its rim and legend. The two
// keyboard views move this transparent cutout over the same stationary well.
function clipKeyFace(context, button, width, height) {
  const points = JSON.parse(button.dataset.surface).map(([x, y]) => [
    x * width,
    y * height,
  ]);
  context.beginPath();
  for (let i = 0; i < points.length; i++) {
    const corner = points[i],
      next = points[(i + 1) % points.length];
    const middle = [(corner[0] + next[0]) / 2, (corner[1] + next[1]) / 2];
    if (!i) {
      const previous = points.at(-1);
      context.moveTo(
        (previous[0] + corner[0]) / 2,
        (previous[1] + corner[1]) / 2,
      );
    }
    context.arcTo(
      ...corner,
      ...middle,
      Math.min(width * 0.045, height * 0.075),
    );
    context.lineTo(...middle);
  }
  context.closePath();
  context.clip();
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

    if (button.dataset.surface) {
      // Build the exposed well and compressed front skirt from this photo.
      // Each column follows its own rim so sloping console keys retain their bevel.
      const points = JSON.parse(button.dataset.surface);
      const [tl, tr, br, bl] = points;
      const travel = parseFloat(button.style.getPropertyValue("--travel-y")) / 100;
      for (let column = 0; column < cell.width; column++) {
        const u = (column + 0.5) / cell.width;
        const rim = bl[1] + (br[1] - bl[1]) *
          Math.max(0, Math.min(1, (u - bl[0]) / (br[0] - bl[0])));
        const top = tl[1] + (tr[1] - tl[1]) *
          Math.max(0, Math.min(1, (u - tl[0]) / (tr[0] - tl[0])));
        const bottom = Math.min(1, rim + travel * 1.45);
        const sx = x + u * w;
        ctx.fillStyle = "#201b18";
        ctx.fillRect(column, top * cell.height, 1, (rim + travel - top) * cell.height);
        ctx.drawImage(photo, sx, y + rim * h, w / cell.width, (bottom - rim) * h,
          column, (rim + travel) * cell.height, 1, (bottom - rim - travel) * cell.height);
      }
      button.style.setProperty("--pressed-well", "url(" + cell.toDataURL() + ")");
      ctx.clearRect(0, 0, cell.width, cell.height);
      clipKeyFace(ctx, button, cell.width, cell.height);
    }
    ctx.drawImage(photo, x, y, w, h, 0, 0, cell.width, cell.height);
    button.style.setProperty("--feedback", "url(" + cell.toDataURL() + ")");
  }
}

export function showKeyTravel(key) {
    key.classList.add("pressedPhoto");
    clearTimeout(key.releaseTimer);
    key.releaseTimer = setTimeout(
      () => key.classList.remove("pressedPhoto"),
      140,
    );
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

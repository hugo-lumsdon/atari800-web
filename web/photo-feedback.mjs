import { el } from "./elements.mjs";
import { feedbackPhoto } from "./photo-scene.mjs";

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

// Inverse-map each destination pixel into the photographed cap. The top and
// rounded ridge travel together. The skirt shortens towards its seated edge.
// This runs once per scene change. Key presses only composite cached images.
function preparePressedCap(photo, button, source, size) {
  const [x, y, w, h] = source;
  const [width, height] = size;
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const ctx = layer.getContext("2d");
  ctx.drawImage(photo, x, y, w, h, 0, 0, width, height);
  const raised = ctx.getImageData(0, 0, width, height);
  const down = ctx.createImageData(width, height);
  const [tl, tr, br, bl] = JSON.parse(button.dataset.surface);
  const dx = parseFloat(button.style.getPropertyValue("--travel-x")) / 100;
  const dy = parseFloat(button.style.getPropertyValue("--travel-y")) / 100;
  const stroke = Number(button.dataset.stroke);
  const depth = dy / stroke;
  const lerp = (a, b, t) => a + (b - a) * t;

  for (let row = 0; row < height; row++) {
    const v = (row + 0.5) / height;
    for (let column = 0; column < width; column++) {
      const u = (column + 0.5) / width;
      const across = Math.max(0, Math.min(1, (u - bl[0]) / (br[0] - bl[0])));
      const top = lerp(tl[1], tr[1], across);
      const edge = lerp(bl[1], br[1], across);
      const ridge = edge + depth * (0.06 + 0.1 * Math.sin(Math.PI * across));
      const base = edge + depth;
      if (v < top || v >= base - dy) continue;
      const front = Math.max(0, (v - ridge) / (base - dy - ridge));
      const fraction = Math.min(1, (v - top) / (ridge - top));
      const left = lerp(tl[0], bl[0], fraction) + front * (dx / stroke - dx);
      const right = lerp(tr[0], br[0], fraction) + front * (dx / stroke - dx);
      if (u < left || u > right) continue;
      const sx = Math.max(
        0,
        Math.min(width - 1, Math.floor((u + dx * front) * width)),
      );
      const sy = Math.min(height - 1, Math.floor((v + dy * front) * height));
      const src = (sy * width + sx) * 4;
      const dst = (row * width + column) * 4;
      down.data.set(raised.data.subarray(src, src + 4), dst);
    }
  }
  ctx.putImageData(down, 0, 0);
  button.style.setProperty("--pressed-cap", "url(" + layer.toDataURL() + ")");
}

export function prepareFeedback() {
  for (const button of document.querySelectorAll(
    "#keyboard button,#consoleKeys button:not([hidden]),#dials button,#drivePower:not([hidden]),#consolePower:not([hidden])",
  )) {
    const layer = feedbackPhoto(button);
    if (!layer) continue;
    const photo = layer.image;
    const [left, top, width, height] = layer.bounds;
    const x =
      (((parseFloat(button.style.left) * 330) / 100 - left) / width) *
      photo.naturalWidth;
    const y =
      (((parseFloat(button.style.top) * 305) / 100 - top) / height) *
      photo.naturalHeight;
    const w =
      ((parseFloat(button.style.width) * 330) / 100 / width) *
      photo.naturalWidth;
    const h =
      ((parseFloat(button.style.height) * 305) / 100 / height) *
      photo.naturalHeight;
    if (!(w > 0 && h > 0)) continue;
    const cell = document.createElement("canvas");
    cell.width = Math.ceil(w);
    cell.height = Math.ceil(h);
    const ctx = cell.getContext("2d");

    if (button.dataset.surface) {
      if (button.dataset.stroke)
        preparePressedCap(
          photo,
          button,
          [x, y, w, h],
          [cell.width, cell.height],
        );
      clipKeyFace(ctx, button, cell.width, cell.height);
    }
    ctx.drawImage(photo, x, y, w, h, 0, 0, cell.width, cell.height);
    button.style.setProperty("--feedback", "url(" + cell.toDataURL() + ")");
  }
}

export function showKeyTravel(key) {
  key.classList.add("pressedPhoto");
  clearTimeout(key.releaseTimer);
  key.releaseTimer = setTimeout(() => key.classList.remove("pressedPhoto"), 50);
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

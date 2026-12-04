import {
  cssMatrix,
  homography,
  photographFace,
  projectedKeys,
  resolveFace,
  roomMaskUrl,
} from "./projection.mjs";

const [inventory, atlas] = await Promise.all([
  fetch("./review.json").then((response) => response.json()),
  fetch("./key-atlas.json").then((response) => response.json()),
]);
const element = (id) => document.getElementById(id);
const selector = element("scene");
const candidate = element("candidate");
const keyboard = element("keyboard-photo");
const stage = element("stage");
const pressed = new Set();
let blinkTimer;
let referenceWidth;
let currentKeys = [];

function showCandidate(visible) {
  candidate.classList.toggle("visible", visible);
  element("before").setAttribute("aria-pressed", String(!visible));
  element("after").setAttribute("aria-pressed", String(visible));
}

function clearPressed() {
  pressed.clear();
  for (const cap of document.querySelectorAll("[data-cap]")) cap.hidden = true;
  for (const key of document.querySelectorAll("[data-key]"))
    key.setAttribute("aria-pressed", "false");
}

function setPressed(id, down) {
  if (down) pressed.add(id);
  else pressed.delete(id);
  for (const cap of document.querySelectorAll("[data-cap]")) {
    if (cap.dataset.cap === id) cap.hidden = !down;
  }
  for (const key of document.querySelectorAll("[data-key]")) {
    if (key.dataset.key === id) key.setAttribute("aria-pressed", String(down));
  }
  const key = currentKeys.find((item) => item.id === id);
  element("key-status").textContent = key
    ? `${key.label} · ${down ? "pressed" : "released"} · calibration preview only`
    : "";
}

function bounds(points, padding = 0) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const x = Math.min(...xs) - padding;
  const y = Math.min(...ys) - padding;
  return {
    x,
    y,
    width: Math.max(...xs) - x + padding,
    height: Math.max(...ys) - y + padding,
  };
}

function polygon(points) {
  return `polygon(${points.map(([x, y]) => `${x}px ${y}px`).join(",")})`;
}

/** The review window and main scene render the identical source and placement. */
function deviceLayer(device, includeKeys = true) {
  const source = inventory.sources[device.source];
  const layer = document.createElement("div");
  layer.className = "device";
  layer.dataset.device = device.id;
  for (const [index, placement] of device.faces.entries()) {
    const face = resolveFace(source, placement);
    const photograph = face.photo ? inventory.sources[face.photo] : source;
    layer.append(photographFace(photograph, face));
    if (
      source.screen &&
      (source.screen.face ? placement.face === source.screen.face : index === 0)
    ) {
      const glass = document.createElement("div");
      glass.className = "photographed-face glass";
      glass.style.width = `${source.size[0]}px`;
      glass.style.height = `${source.size[1]}px`;
      glass.style.clipPath = polygon(source.screen.outline);
      glass.style.transformOrigin = "0 0";
      glass.style.transform = cssMatrix(
        homography(face.source, face.destination),
      );
      layer.append(glass);
    }
  }
  if (includeKeys && source.keyboard) addKeys(layer, source, device);
  return layer;
}

function addKeys(layer, source, device) {
  const keys = projectedKeys(source, device, atlas);
  for (const key of keys) {
    // A second copy of the original cap pixels moves a small distance down the
    // same photographed plane. The footprint stays clipped to that key only.
    const cap = photographFace(source, {
      ...key.face,
      outline: key.sourceOutline,
    });
    cap.classList.add("pressed-cap");
    cap.dataset.cap = key.id;
    cap.hidden = true;
    const shifted = [...key.matrix];
    // Translate in scene coordinates; never scale or shear neighbouring keys.
    const travel = key.kind === "console" ? 1.0 : 1.6;
    shifted[3] += travel * shifted[6];
    shifted[4] += travel * shifted[7];
    shifted[5] += travel;
    cap.style.transform = cssMatrix(shifted);
    const mask = document.createElement("div");
    mask.className = "cap-mask";
    mask.style.clipPath = polygon(key.capOutline);
    mask.append(cap);
    layer.append(mask);

    const keyBounds = bounds(key.outline);
    const button = document.createElement("button");
    button.className = "key-target";
    button.dataset.key = key.id;
    button.setAttribute("aria-label", key.label);
    button.setAttribute("aria-pressed", "false");
    button.title = key.label;
    Object.assign(button.style, {
      left: `${keyBounds.x}px`,
      top: `${keyBounds.y}px`,
      width: `${keyBounds.width}px`,
      height: `${keyBounds.height}px`,
      clipPath: polygon(
        key.outline.map(([x, y]) => [x - keyBounds.x, y - keyBounds.y]),
      ),
    });
    button.onpointerdown = (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      setPressed(key.id, true);
    };
    button.onpointerup =
      button.onpointercancel =
      button.onlostpointercapture =
        () => setPressed(key.id, false);
    button.onkeydown = (event) => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      event.preventDefault();
      setPressed(key.id, true);
    };
    button.onkeyup = () => setPressed(key.id, false);
    layer.append(button);
  }
}

function fitPlanes() {
  for (const plane of document.querySelectorAll(".scene-plane")) {
    plane.style.transform = `scale(${stage.clientWidth / referenceWidth})`;
  }
}

function fitKeyboard() {
  const plane = keyboard.firstElementChild;
  if (!plane) return;
  const width = Number(plane.dataset.width);
  const height = Number(plane.dataset.height);
  const scale = keyboard.clientWidth / width;
  keyboard.style.height = `${height * scale}px`;
  plane.style.transform = `scale(${scale})`;
}

function loadScene() {
  clearInterval(blinkTimer);
  clearPressed();
  const id = selector.value;
  const scene = inventory.scenes[id];
  const [width, height] = scene.referenceSize;
  referenceWidth = width;
  stage.style.aspectRatio = `${width}/${height}`;
  stage.style.width = `min(100%, calc((100vh - 230px) * ${width}/${height}))`;
  for (const plane of document.querySelectorAll(".scene-plane")) {
    plane.style.width = `${width}px`;
    plane.style.height = `${height}px`;
  }
  const original = element("original");
  original.src = `../../web/backgrounds/${id}.webp`;
  const unchanged = original.cloneNode();
  unchanged.removeAttribute("id");
  unchanged.alt = "Original room outside equipment masks";
  candidate.replaceChildren(unchanged);
  if (scene.fill) {
    const fill = new Image();
    fill.src = scene.fill.file;
    fill.alt = "Room repair behind removed equipment";
    fill.className = "room";
    fill.style.maskImage = roomMaskUrl(width, height, scene.fill.outlines);
    fill.style.maskSize = "100% 100%";
    candidate.append(fill);
  }
  for (const device of scene.devices) candidate.append(deviceLayer(device));
  const computer = scene.devices.find((device) => device.id === "computer");
  keyboard.replaceChildren();
  currentKeys = computer
    ? projectedKeys(inventory.sources[computer.source], computer, atlas)
    : [];
  if (computer) {
    const box = bounds(
      computer.faces.flatMap((face) => face.destination),
      6,
    );
    const plane = document.createElement("div");
    plane.className = "keyboard-plane";
    plane.dataset.width = box.width;
    plane.dataset.height = box.height;
    const content = deviceLayer(computer);
    content.style.transform = `translate(${-box.x}px,${-box.y}px)`;
    plane.append(content);
    keyboard.append(plane);
    fitKeyboard();
  }
  const keyboardKeys = currentKeys.filter(
    (key) => key.kind === "keyboard",
  ).length;
  const consoleKeys = currentKeys.length - keyboardKeys;
  element("status").textContent = scene.notes.join(" ");
  element("coverage").textContent =
    `Real-photo replacements: ${scene.replacedParts.join(", ")}. Shared calibration: ${keyboardKeys} keyboard keys + ${consoleKeys} console keys. Not yet accepted for deployment.`;
  showCandidate(false);
  fitPlanes();
}

for (const id of Object.keys(inventory.scenes))
  selector.add(new Option(id, id));
selector.value = "130xe-ntsc-tv";
selector.onchange = loadScene;
element("before").onclick = () => {
  clearInterval(blinkTimer);
  showCandidate(false);
};
element("after").onclick = () => {
  clearInterval(blinkTimer);
  showCandidate(true);
};
element("blink").onclick = () => {
  clearInterval(blinkTimer);
  blinkTimer = setInterval(
    () => showCandidate(!candidate.classList.contains("visible")),
    900,
  );
};
element("outlines").onchange = (event) =>
  document.body.classList.toggle("show-outlines", event.target.checked);
element("keyboard-toggle").onchange = (event) => {
  element("keyboard-panel").hidden = !event.target.checked;
  fitKeyboard();
};
window.addEventListener("blur", clearPressed);
new ResizeObserver(fitPlanes).observe(stage);
new ResizeObserver(fitKeyboard).observe(keyboard);
loadScene();

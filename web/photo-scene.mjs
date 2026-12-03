// Hardware geometry lives in the photograph's local [0, 1] coordinates. Scenes
// select packages; this projection is the only place that translates them into
// the workstation's legacy 330 x 305 interaction grid.
const grid = [330, 305];
const imageCache = new Map();
let activeLayers = {};
let activeMap, attachmentObserver;

export function projectRectangle([x, y, w, h], [u, v, width, height]) {
  return [x + u * w, y + v * h, width * w, height * h];
}

// A photographed cable can follow two independently positioned devices. The
// transform changes only the cutout's scale/rotation, never its source pixels.
export function attachedTransform(item, hardware) {
  const attachment = item.attachment;
  const source = attachment.source.map(([u, v]) => [
    u * item.placement[2],
    v * item.placement[3],
  ]);
  const targets = attachment.targets.map(({ role, point: [u, v] }) => {
    const [x, y, w, h] = hardware[role].placement;
    return [x + u * w, y + v * h];
  });
  const dx = source[1][0] - source[0][0],
    dy = source[1][1] - source[0][1];
  const ex = targets[1][0] - targets[0][0],
    ey = targets[1][1] - targets[0][1];
  const length = dx * dx + dy * dy;
  if (!length) throw new Error("Cable attachment points must differ");
  const a = (ex * dx + ey * dy) / length;
  const b = (ey * dx - ex * dy) / length;
  return [
    a,
    b,
    -b,
    a,
    targets[0][0] - item.placement[0] - a * source[0][0] + b * source[0][1],
    targets[0][1] - item.placement[1] - b * source[0][0] - a * source[0][1],
  ];
}

function renderAttachments(map) {
  if (!map) return;
  const scale = document.getElementById("hardware").clientWidth / map.canvas[0];
  for (const [role, item] of Object.entries(map.hardware)) {
    if (!item.attachment) continue;
    const matrix = attachedTransform(item, map.hardware);
    matrix[4] *= scale;
    matrix[5] *= scale;
    const image = activeLayers[role].image;
    image.style.transformOrigin = "0 0";
    image.style.transform = "matrix(" + matrix.join(",") + ")";
  }
}

function bounds(points) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  return [left, top, Math.max(...xs) - left, Math.max(...ys) - top];
}

export function resolveScene(id, definitions, catalog, custom = {}) {
  const scene = definitions.scenes[id];
  if (!scene) throw new Error("Unknown photographic scene: " + id);
  const [width, height] = definitions.canvas;
  const hardware = {};

  for (const [role, packageId] of Object.entries(scene.components)) {
    const item = catalog.packages[packageId];
    if (!item || item.role !== role)
      throw new Error("Invalid hardware package: " + packageId);
    const placement =
      custom.placements?.[packageId] ||
      scene.placements?.[role] ||
      item.placement;
    const rect = placement.map(
      (value, axis) => (value * grid[axis % 2]) / (axis % 2 ? height : width),
    );
    hardware[role] = { ...item, placement, id: packageId, bounds: rect };
  }

  const project = (role, [u, v]) => {
    const [x, y, w, h] = hardware[role].bounds;
    return [x + u * w, y + v * h];
  };
  const polygon = (role, points) => points.map((point) => project(role, point));
  const rectangle = (role, [x, y, w, h]) =>
    bounds(
      polygon(role, [
        [x, y],
        [x + w, y + h],
      ]),
    );
  const display = hardware.display;
  const computer = hardware.computer;
  const keyRole = computer ? "computer" : "controller";
  const input = hardware[keyRole];
  const machineRole = computer ? "computer" : "console";
  const machine = hardware[machineRole];
  const drive = hardware.drive;
  const glass = bounds(polygon("display", display.glassQuad));
  const [gx, gy, gw, gh] = glass;
  const glassQuad = polygon("display", display.glassQuad).map(([x, y]) => [
    (x - gx) / gw,
    (y - gy) / gh,
  ]);
  const dials = display.dials.map(([target, cx, cy, rx, ry, options = {}]) => {
    const points =
      options.shape === "rect"
        ? [
            [cx - rx, cy - ry],
            [cx + rx, cy - ry],
            [cx + rx, cy + ry],
            [cx - rx, cy + ry],
          ]
        : Array.from({ length: 24 }, (_, i) => [
            cx + rx * Math.cos((i * Math.PI) / 12),
            cy + ry * Math.sin((i * Math.PI) / 12),
          ]);
    return [target, polygon("display", points), options];
  });

  return {
    id,
    hardware,
    canvas: definitions.canvas,
    background: custom.background || definitions.backgrounds[scene.background],
    backgroundFit: custom.backgroundFit || "cover",
    keyRole,
    bindings: input?.bindings || {},
    keys: (input?.keys || []).map(([name, points]) => [
      name,
      polygon(keyRole, points),
    ]),
    dials,
    glass,
    glassQuad,
    pullPower: display.pullPower || false,
    badge: machine?.badge ? rectangle(machineRole, machine.badge) : null,
    consolePower:
      machineRole === "console" ? polygon(machineRole, machine.power) : null,
    cartridgeSlot:
      machineRole === "console" ? polygon(machineRole, machine.slot) : null,
    drivePower: drive ? polygon("drive", drive.power) : null,
    driveOutline: drive ? polygon("drive", drive.slot) : null,
    driveLamp: drive ? rectangle("drive", drive.activityLamp) : null,
    drivePowerLamp: drive ? rectangle("drive", drive.powerLamp) : null,
    signalInput: scene.signalInput,
  };
}

export async function loadSceneCatalog(load, revision) {
  const suffix = "?revision=" + encodeURIComponent(revision);
  const [definitions, catalog] = await Promise.all([
    load("./scenes.json" + suffix, true),
    load("./hardware/manifest.json" + suffix, true),
  ]);
  if (definitions.version !== 1 || catalog.version !== 1)
    throw new Error("Unsupported photographic scene format");
  return {
    resolve: (id, custom) => resolveScene(id, definitions, catalog, custom),
  };
}

function loadImage(url) {
  if (!imageCache.has(url)) {
    const image = new Image();
    image.src = url;
    const ready = image.decode().then(() => image);
    imageCache.set(url, ready);
    ready.catch(() => imageCache.delete(url));
  }
  return imageCache.get(url);
}

// Decode the complete next setup before replacing the current one. A slow image
// request cannot expose a half-built scene or attach new controls to old hardware.
export async function prepareScene(map) {
  const background = await loadImage(map.background.image);
  const layers = Object.fromEntries(
    await Promise.all(
      Object.entries(map.hardware).map(async ([role, item]) => [
        role,
        await loadImage(item.image),
      ]),
    ),
  );
  const keyboard = new Image();
  if (map.hardware[map.keyRole]) {
    keyboard.src = map.hardware[map.keyRole].image;
    await keyboard.decode();
  }
  return { background, layers, keyboard };
}

export function mountScene(map, prepared, place) {
  activeMap = map;
  const background = document.getElementById("scene");
  background.src = prepared.background.src;
  background.alt = "Workstation room";
  background.style.objectFit = map.backgroundFit;
  activeLayers = {};
  for (const [role, image] of Object.entries(prepared.layers)) {
    image.dataset.role = role;
    image.dataset.package = map.hardware[role].id;
    image.alt = map.hardware[role].source;
    image.draggable = false;
    place(image, map.hardware[role].bounds);
    activeLayers[role] = { image, bounds: map.hardware[role].bounds };
  }
  document
    .getElementById("hardware")
    .replaceChildren(...Object.values(prepared.layers));
  renderAttachments(map);
  if (!attachmentObserver) {
    attachmentObserver = new ResizeObserver(() => renderAttachments(activeMap));
    attachmentObserver.observe(document.getElementById("hardware"));
  }
  const keyboard = prepared.keyboard;
  keyboard.id = "keyPhoto";
  keyboard.alt = "";
  if (map.hardware[map.keyRole])
    place(keyboard, map.hardware[map.keyRole].bounds);
  document.getElementById("keyboard").dataset.photoRole = map.keyRole;
  document.getElementById("keyPhoto").replaceWith(keyboard);
}

export function previewPlacements(map, place) {
  activeMap = map;
  for (const [role, layer] of Object.entries(activeLayers)) {
    layer.bounds = map.hardware[role].bounds;
    place(layer.image, layer.bounds);
  }
  renderAttachments(map);
}

export function forgetPhoto(url) {
  imageCache.delete(url);
}

// Pressed-state pixels come from the corresponding hardware image, never from
// a screenshot of a room or a second flattened scene copy.
export function feedbackPhoto(button) {
  const role = button.closest("#keyboard, #consoleKeys")
    ? document.getElementById("keyboard").dataset.photoRole
    : button.id === "drivePower"
      ? "drive"
      : button.id === "consolePower"
        ? "console"
        : "display";
  return activeLayers[role];
}

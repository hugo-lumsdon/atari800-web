import {
  homography,
  project,
  projectedKeys,
  resolveFace,
} from "./hardware-geometry.mjs";

const rasters = new Map();
const scenes = new Map();

async function photograph(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

export function bounds(points) {
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
}

function path(context, points) {
  context.beginPath();
  points.forEach(([x, y], n) =>
    n ? context.lineTo(x, y) : context.moveTo(x, y),
  );
  context.closePath();
}

/** Sample original photo pixels, never generated labels or replacement keys. */
async function raster(source) {
  if (!rasters.has(source.file))
    rasters.set(
      source.file,
      (async () => {
        const image = await photograph(source.file);
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        return {
          pixels: context.getImageData(0, 0, canvas.width, canvas.height),
          scale: [
            canvas.width / source.size[0],
            canvas.height / source.size[1],
          ],
        };
      })(),
    );
  return rasters.get(source.file);
}

/** Exact inverse perspective mapping avoids mesh seams through small legends.
 * This runs only when the layout changes. Emulator frames do no photo work. */
async function paintFace(context, source, face, screen) {
  const { pixels, scale } = await raster(source);
  const matrix = homography(face.destination, face.source);
  const outline = face.outline.map((point) =>
    project(homography(face.source, face.destination), point),
  );
  const [left, top, width, height] = bounds(outline);
  const x0 = Math.floor(left),
    y0 = Math.floor(top);
  const tile = document.createElement("canvas");
  tile.width = Math.ceil(width) + 2;
  tile.height = Math.ceil(height) + 2;
  const ctx = tile.getContext("2d");
  const output = ctx.createImageData(tile.width, tile.height);
  const [a, b, c, d, e, f, g, h] = matrix;
  const input = pixels.data;
  for (let y = 0; y < tile.height; y++) {
    const py = y + y0 + 0.5;
    for (let x = 0; x < tile.width; x++) {
      const px = x + x0 + 0.5,
        divisor = g * px + h * py + 1;
      const sx = ((a * px + b * py + c) / divisor) * scale[0] - 0.5;
      const sy = ((d * px + e * py + f) / divisor) * scale[1] - 0.5;
      const ix = Math.floor(sx),
        iy = Math.floor(sy);
      if (ix < 0 || iy < 0 || ix + 1 >= pixels.width || iy + 1 >= pixels.height)
        continue;
      const tx = sx - ix,
        ty = sy - iy,
        offset = (y * tile.width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const i = (iy * pixels.width + ix) * 4 + channel;
        output.data[offset + channel] =
          input[i] * (1 - tx) * (1 - ty) +
          input[i + 4] * tx * (1 - ty) +
          input[i + pixels.width * 4] * (1 - tx) * ty +
          input[i + pixels.width * 4 + 4] * tx * ty;
      }
      output.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(output, 0, 0);
  context.save();
  path(context, outline);
  context.clip();
  context.drawImage(tile, x0, y0);
  if (screen) {
    path(
      context,
      screen.outline.map((point) =>
        project(homography(face.source, face.destination), point),
      ),
    );
    context.fillStyle = "#111315";
    context.fill();
  }
  context.restore();
}

/** Every interactive outline follows the same photographed face as its pixels. */
export function sceneGeometry(inventory, atlas, id) {
  const scene = inventory.scenes[id];
  if (!scene) throw new Error("Unknown hardware scene: " + id);
  const [width, height] = scene.referenceSize;
  const normalise = ([x, y]) => [(330 * x) / width, (305 * y) / height];
  const result = {
    keys: [],
    dials: [],
    lamps: [],
    devices: [],
    size: [width, height],
  };
  for (const device of scene.devices) {
    const source = inventory.sources[device.source];
    const plane = (name) => {
      const placement = device.faces.find((p) =>
        name ? p.face === name : true,
      );
      if (!placement)
        throw new Error(`Missing ${name} face on ${source.model}`);
      const face = resolveFace(source, placement);
      return (point) =>
        normalise(project(homography(face.source, face.destination), point));
    };
    const all = device.faces.flatMap((p) => {
      const face = resolveFace(source, p);
      return face.outline.map((point) =>
        normalise(project(homography(face.source, face.destination), point)),
      );
    });
    result.devices.push({ id: device.id, model: source.model, outline: all });
    if (source.keyboard)
      result.keys = projectedKeys(source, device, atlas).map((key) => [
        key.label,
        key.outline.map(normalise),
        {
          id: key.id,
          kind: key.kind,
          capOutline: key.capOutline.map(normalise),
          travel:
            key.kind === "console"
              ? (1.0 * 305) / height
              : (1.6 * 305) / height,
        },
      ]);
    if (source.badge)
      result.badge = source.badge.outline.map(plane(source.badge.face));
    if (source.screen) {
      const convert = plane(source.screen.face);
      result.glass = source.screen.quad.map(convert);
      result.glassOutline = source.screen.outline.map(convert);
      result.receiver = bounds(all);
    }
    for (const control of source.controls ?? []) {
      const item = {
        ...control,
        outline: control.outline.map(plane(control.face)),
      };
      if (control.action === "media") result.drive = item.outline;
      else if (control.action === "robot") result.driveLamp = item.outline;
      else result.dials.push(item);
    }
    for (const lamp of source.lamps ?? [])
      result.lamps.push({
        ...lamp,
        outline: lamp.outline.map(plane(lamp.face)),
      });
  }
  return result;
}

/** Assets remain independent. This small cached composite is just the view and
 * feedback texture shared by the room and draggable keyboard. */
export async function renderScene(inventory, id) {
  if (scenes.has(id)) return scenes.get(id);
  const pending = (async () => {
    const scene = inventory.scenes[id];
    const [width, height] = scene.referenceSize;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    const [original, room] = await Promise.all([
      photograph(`./backgrounds/${id}.webp`),
      photograph(scene.fill.file),
    ]);
    context.drawImage(original, 0, 0, width, height);
    const mask = document.createElement("canvas");
    mask.width = width;
    mask.height = height;
    const maskContext = mask.getContext("2d");
    maskContext.filter = "blur(6px)";
    maskContext.fillStyle = "white";
    for (const outline of scene.fill.outlines) {
      path(maskContext, outline);
      maskContext.fill();
    }
    maskContext.filter = "none";
    maskContext.globalCompositeOperation = "source-in";
    maskContext.drawImage(room, 0, 0, width, height);
    context.drawImage(mask, 0, 0);
    for (const device of scene.devices) {
      const source = inventory.sources[device.source];
      for (const [index, placement] of device.faces.entries()) {
        const face = resolveFace(source, placement);
        const screen =
          source.screen &&
          (source.screen.face
            ? placement.face === source.screen.face
            : index === 0)
            ? source.screen
            : null;
        await paintFace(
          context,
          face.photo ? inventory.sources[face.photo] : source,
          face,
          screen,
        );
      }
      // Let input, audio and emulator frames run between independent items.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!blob) throw new Error("Could not prepare the photographic scene");
    // Retain the small finished view, not a decoded photo and RGBA duplicate of
    // every source across all twelve setups. HTTP caching handles future loads.
    rasters.clear();
    return URL.createObjectURL(blob);
  })();
  scenes.set(id, pending);
  try {
    return await pending;
  } catch (error) {
    scenes.delete(id);
    throw error;
  }
}

export async function loadHardware() {
  const revision = document.querySelector(
    'meta[name="player-revision"]',
  ).content;
  const read = async (name) => {
    const response = await fetch(
      `./hardware/${name}.json?revision=${encodeURIComponent(revision)}`,
    );
    if (!response.ok) throw new Error("Hardware assets could not be loaded");
    return response.json();
  };
  const [inventory, atlas] = await Promise.all([
    read("scenes"),
    read("key-atlas"),
  ]);
  // Photograph and calibration updates must arrive from the same release,
  // including for returning visitors with a warm GitHub Pages cache.
  const version = "?revision=" + encodeURIComponent(revision);
  for (const source of Object.values(inventory.sources)) source.file += version;
  for (const scene of Object.values(inventory.scenes))
    scene.fill.file += version;
  return { inventory, atlas };
}

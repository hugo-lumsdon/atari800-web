/** Project photographed faces and their controls with one shared homography. */
export function homography(from, to) {
  if (
    !Array.isArray(from) ||
    !Array.isArray(to) ||
    from.length !== 4 ||
    to.length !== 4
  ) {
    throw new Error(
      "A photographed face needs four source and destination corners",
    );
  }
  if (
    [...from, ...to].some(
      (point) => point.length !== 2 || !point.every(Number.isFinite),
    )
  ) {
    throw new Error("Photographic corners must contain finite x/y coordinates");
  }

  const rows = from.flatMap(([x, y], i) => {
    const [u, v] = to[i];
    return [
      [x, y, 1, 0, 0, 0, -x * u, -y * u, u],
      [0, 0, 0, x, y, 1, -x * v, -y * v, v],
    ];
  });

  for (let column = 0; column < 8; column++) {
    let pivot = column;
    for (let row = column + 1; row < 8; row++) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column]))
        pivot = row;
    }
    [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
    const divisor = rows[column][column];
    if (Math.abs(divisor) < 1e-10)
      throw new Error("Degenerate photographic face");
    rows[column] = rows[column].map((n) => n / divisor);
    for (let row = 0; row < 8; row++) {
      if (row === column) continue;
      const factor = rows[row][column];
      rows[row] = rows[row].map((n, i) => n - factor * rows[column][i]);
    }
  }

  return [...rows.map((row) => row[8]), 1];
}

export function project(matrix, [x, y]) {
  const [a, b, c, d, e, f, g, h] = matrix;
  const divisor = g * x + h * y + 1;
  if (Math.abs(divisor) < 1e-10)
    throw new Error("Point is outside the camera plane");
  return [(a * x + b * y + c) / divisor, (d * x + e * y + f) / divisor];
}

export function cssMatrix(matrix) {
  const [a, b, c, d, e, f, g, h] = matrix;
  return `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, 1].join(",")})`;
}

/** The original photo pixels remain unchanged; CSS only projects visible faces. */
export function photographFace(source, face) {
  const photo = new Image();
  photo.src = source.file;
  photo.alt = source.model;
  photo.style.width = `${source.size[0]}px`;
  photo.style.height = `${source.size[1]}px`;
  photo.style.clipPath = `polygon(${face.outline.map(([x, y]) => `${x}px ${y}px`).join(",")})`;
  photo.style.transformOrigin = "0 0";
  photo.style.transform = cssMatrix(homography(face.source, face.destination));
  photo.className = "photographed-face";
  return photo;
}

/** Resolve the shared source face without copying its calibration per scene. */
export function resolveFace(source, placement) {
  const definition = placement.face
    ? source.faces?.[placement.face]
    : placement;
  if (!definition)
    throw new Error(`Unknown face ${placement.face} on ${source.model}`);
  return { ...definition, destination: placement.destination };
}

/** Keys use precisely the same source plane as the photographed keyboard. */
export function projectedKeys(source, device, atlas) {
  const model = atlas.models[source.keyboard];
  if (!model) return [];
  const placement = device.faces.find((face) => face.face === "top");
  if (!placement)
    throw new Error(`Keyboard plane is missing on ${source.model}`);
  const face = resolveFace(source, placement);
  const matrix = homography(face.source, face.destination);
  return model.keys.map((key) => ({
    ...key,
    sourceOutline: key.capOutline ?? key.outline,
    outline: key.outline.map((point) => project(matrix, point)),
    capOutline: (key.capOutline ?? key.outline).map((point) =>
      project(matrix, point),
    ),
    matrix,
    face,
  }));
}

/** Blend the repair into the original room rather than leaving a rectangular rim. */
export function roomMaskUrl(width, height, outlines, feather = 6) {
  const paths = outlines
    .map(
      (points) =>
        `<polygon points="${points.map((point) => point.join(",")).join(" ")}"/>`,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><filter id="edge" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${feather}"/></filter></defs><g fill="white" filter="url(#edge)">${paths}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

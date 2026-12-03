export function place(node, [x, y, width, height]) {
  Object.assign(node.style, {
    left: (x / 330) * 100 + "%",
    top: (y / 305) * 100 + "%",
    width: (width / 330) * 100 + "%",
    height: (height / 305) * 100 + "%",
  });
}

export function placeOutline(node, points) {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  place(node, [x, y, w, h]);
  node.style.clipPath =
    "polygon(" +
    points
      .map(
        ([px, py]) => ((px - x) / w) * 100 + "% " + ((py - y) / h) * 100 + "%",
      )
      .join(",") +
    ")";
}

// The cap can travel into its own front bevel. Include this short sweep in the
// button clip so the front edge stays visible as it descends.
export function placeKeyCap(button, points, clearance) {
  const xs = points.map(([x]) => x),
    ys = points.map(([, y]) => y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const width = Math.max(...xs) - left,
    faceHeight = Math.max(...ys) - top;
  // A stepped Return spans two rows. Clip its full concave silhouette so
  // the neighbouring punctuation key remains visible in the inset corner.
  if (points.length > 4) {
    placeOutline(button, points);
    button.dataset.surface = JSON.stringify(
      points.map(([x, y]) => [(x - left) / width, (y - top) / faceHeight]),
    );
    button.style.setProperty("--travel-x", "0%");
    button.style.setProperty("--travel-y", "5%");
    return;
  }
  // A sloping Space bar has a tall bounding box even though its face is thin.
  // Measure the two side edges, so photographic perspective cannot multiply
  // its apparent key travel or pull neighbouring pixels into the pressed cap.
  const surfaceHeight =
    (Math.abs(points[3][1] - points[0][1]) +
      Math.abs(points[2][1] - points[1][1])) /
    2;
  const depth = Math.min(
    surfaceHeight * 0.55,
    Math.max(surfaceHeight * 0.35, clearance - 0.18),
  );
  const isXL = document
    .getElementById("stage")
    .dataset.scene.startsWith("800xl-");
  const space = button.textContent === "Space";
  // The long front edge makes the same displacement more visible on Space.
  const stroke = space ? 0.2 : button.dataset.bit ? 0.25 : isXL ? 0.34 : 0.36;
  button.dataset.stroke = String(stroke);
  const travel = depth * stroke;
  const height = faceHeight + depth;
  // Console keys follow the slanted seam into their recessed front lip.
  const lean = button.dataset.bit ? (points[3][0] - points[0][0]) * 0.16 : 0;
  const origin = Math.min(left, ...points.slice(2).map(([x]) => x + lean));
  const span =
    Math.max(left + width, ...points.slice(2).map(([x]) => x + lean)) - origin;
  const [tl, tr, br, bl] = points;
  const shifted = ([x, y]) => [x + lean * stroke, y + travel];
  const outline = [tl, tr];
  if (tr[0] > br[0]) outline.push(shifted(tr));
  else outline.push(br);
  outline.push([br[0] + lean, br[1] + depth], [bl[0] + lean, bl[1] + depth]);
  if (bl[0] < tl[0]) outline.push(bl);
  else outline.push(shifted(tl));
  placeOutline(button, outline);
  button.dataset.surface = JSON.stringify(
    points.map(([x, y]) => [(x - origin) / span, (y - top) / height]),
  );
  button.style.setProperty("--travel-x", (100 * lean * stroke) / span + "%");
  button.style.setProperty("--travel-y", (100 * travel) / height + "%");
}

// All positions are projected from the shared real hardware calibrations.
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
        ([px, py]) =>
          (((px - x) / w) * 100).toFixed(6) +
          "% " +
          (((py - y) / h) * 100).toFixed(6) +
          "%",
      )
      .join(",") +
    ")";
}

/** Move only the individually traced key top inside its own footprint. */
export function placeKeyCap(button, points, cap) {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  const w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  placeOutline(button, points);
  button.dataset.surface = JSON.stringify(
    cap.capOutline.map(([px, py]) => [(px - x) / w, (py - y) / h]),
  );
  button.dataset.keyId = cap.id;
  button.style.setProperty(
    "--surface",
    "polygon(" +
      cap.capOutline
        .map(
          ([px, py]) =>
            ((px - x) / w) * 100 + "% " + ((py - y) / h) * 100 + "%",
        )
        .join(",") +
      ")",
  );
  button.style.setProperty("--travel-x", "0%");
  button.style.setProperty("--travel-y", (100 * cap.travel) / h + "%");
}

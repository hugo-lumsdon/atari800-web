// Scene landmarks use the same 330 by 305 reference grid regardless of source aspect.
// Each row contains glass, keyboard, console switches, badge, drive slot and dial centres.
export const sceneMaps = {
  "130xe-ntsc-monitor": [
    [118, 29, 95, 113],
    [94, 218, 145, 47],
    [166, 207, 72, 10],
    [96, 198, 20, 11],
    [259, 231, 41, 13],
    [
      [160, 163, "volume"],
      [173, 163, "brightness"],
      [187, 163, "contrast"],
      [199, 163, "settings"],
      [211, 163, "power"],
    ],
  ],
  "130xe-ntsc-tv": [
    [104.6053, 35.3294, 94.3421, 117.0085],
    [82.5, 222.0244, 157.8947, 51.8597],
    [165.1974, 210.0319, 75.9868, 12.6408],
    [82.1053, 205.4942, 22.8947, 7.4548],
    [270.3947, 205.8183, 40.8553, 6.8066],
    [[222.8289, 28.5228, "volume"], [223.4211, 55.101, "tune"], [223.8158, 93.6716, "tune"]],
  ],
  "130xe-pal-monitor": [
    [113, 22, 100, 123],
    [88, 223, 143, 48],
    [164, 209, 72, 12],
    [91, 200, 20, 11],
    [255, 238, 46, 13],
    [
      [186, 165, "volume"],
      [196, 165, "brightness"],
      [206, 165, "settings"],
      [216, 165, "power"],
    ],
  ],
  "130xe-pal-tv": [
    [92, 25, 116, 125],
    [33, 218, 168, 57],
    [132, 204, 74, 13],
    [46, 198, 23, 12],
    [238, 236, 73, 15],
    [
      [232, 72, "volume"],
      [232, 100, "brightness"],
      [232, 125, "tune"],
      [235, 153, "power"],
    ],
  ],
  "800-ntsc-monitor": [
    [106.776, 40.84, 98.684, 114.74],
    [84.474, 220.728, 133.026, 42.136],
    [220.658, 217.163, 18.553, 43.757],
    [94.737, 206.142, 44.408, 11.668],
    [262.105, 182.157, 51.711, 21.392],
    [[222.829, 51.211, "volume"], [222.829, 77.465, "brightness"], [222.829, 103.395, "colour"], [222.829, 129.325, "contrast"], [222.434, 154.931, "standby"]],
  ],
  "800-ntsc-tv": [
    [109, 35, 83, 108],
    [88, 210, 114, 44],
    [208, 209, 16, 45],
    [97, 189, 20, 15],
    [255, 203, 46, 14],
    [
      [216, 46, "volume"],
      [216, 79, "tune"],
      [218, 104, "power"],
    ],
  ],
  "800-pal-monitor": [
    [121, 22, 86, 106],
    [78, 210, 138, 52],
    [223, 208, 17, 46],
    [91, 186, 17, 19],
    [258, 176, 62, 21],
    [
      [163, 156, "volume"],
      [175, 156, "brightness"],
      [187, 156, "contrast"],
      [204, 156, "power"],
    ],
  ],
  "800-pal-tv": [
    [102, 29, 97, 121],
    [84, 216, 119, 44],
    [207, 215, 16, 45],
    [98, 194, 18, 16],
    [245, 209, 69, 16],
    [
      [224, 53, "tune"],
      [221, 125, "volume"],
      [227, 150, "power"],
    ],
  ],
  "800xl-ntsc-monitor": [
    [106, 32, 95, 118],
    [81, 205, 143, 53],
    [231, 202, 15, 68],
    [85, 187, 17, 13],
    [260, 216, 51, 16],
    [
      [219, 44, "volume"],
      [219, 68, "brightness"],
      [219, 91, "contrast"],
      [219, 113, "colour"],
      [219, 154, "power"],
    ],
  ],
  "800xl-ntsc-tv": [
    [110, 33, 93, 123],
    [69, 204, 145, 53],
    [218, 203, 15, 65],
    [74, 186, 15, 15],
    [257, 235, 59, 18],
    [
      [223, 43, "tune"],
      [223, 76, "volume"],
      [222, 100, "brightness"],
      [222, 120, "contrast"],
      [224, 159, "power"],
    ],
  ],
  "800xl-pal-monitor": [
    [107, 26, 94, 122],
    [80, 201, 136, 52],
    [222, 199, 15, 66],
    [82, 184, 17, 14],
    [263, 202, 52, 15],
    [
      [221, 47, "settings"],
      [221, 79, "volume"],
      [221, 100, "brightness"],
      [221, 122, "contrast"],
      [221, 148, "power"],
    ],
  ],
  "800xl-pal-tv": [
    [112, 32, 86, 110],
    [79, 190, 142, 58],
    [228, 189, 14, 65],
    [81, 174, 19, 13],
    [263, 169, 53, 15],
    [
      [216, 49, "tune"],
      [216, 124, "volume"],
      [216, 143, "power"],
    ],
  ],
};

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
  const depth = Math.min(faceHeight * 0.85, Math.max(faceHeight * 0.36, clearance - 0.18));
  const isXL = document.getElementById("stage").dataset.scene.startsWith("800xl-");
  const space = button.textContent === "Space";
  // The long front edge makes the same displacement more visible on Space.
  const stroke = space ? (isXL ? 0.32 : 0.42) : (isXL ? 0.49 : 0.56);
  button.dataset.stroke = String(stroke);
  const travel = depth * stroke;
  const height = faceHeight + depth;
  // Console keys follow the slanted seam into their recessed front lip.
  const lean = button.dataset.bit ? (points[3][0] - points[0][0]) * 0.16 : 0;
  const origin = Math.min(left, ...points.slice(2).map(([x]) => x + lean));
  const span = Math.max(left + width, ...points.slice(2).map(([x]) => x + lean)) - origin;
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

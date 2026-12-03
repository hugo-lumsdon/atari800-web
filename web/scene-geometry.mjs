// Scene landmarks use the same 330 by 305 reference grid regardless of source aspect.
// Each row contains glass, keyboard, console switches, badge, drive slot and dial centres.
export const sceneMaps = {
  "130xe-ntsc-monitor": [
    [118, 29, 95, 113],
    [95.232, 221.032, 139.741, 41.215],
    [166.972, 207.703, 70.755, 10.346],
    [86.776, 188.596, 75.61, 32.389],
    [265.64, 226.83, 33.26, 4.53],
    [[160, 163, "volume"], [173, 163, "brightness"], [187, 163, "contrast"], [199, 163, "settings"], [211, 163, "power"]],
  ],
  "130xe-ntsc-tv": [
    [108, 37, 95, 116],
    [84.716, 224.459, 148.284, 40.379],
    [160.337, 211.137, 75.95, 10.352],
    [73.636, 191.811, 81.487, 32.602],
    [275.19, 211.29, 38.96, 4.6],
    [[223, 57, "tune"], [219, 76, "volume"], [226, 78, "power"]],
  ],
  "130xe-pal-monitor": [
    [113, 22, 100, 123],
    [88.576, 222.363, 136.143, 43.229],
    [158.461, 208.325, 69.169, 10.899],
    [80.036, 188.153, 73.936, 34.16],
    [260.33, 233.93, 40.88, 4.49],
    [[186, 165, "volume"], [196, 165, "brightness"], [206, 165, "settings"], [216, 165, "power"]],
  ],
  "130xe-pal-tv": [
    [92, 25, 116, 125],
    [34.658, 224.065, 161.316, 44.614],
    [119.706, 209.938, 80.871, 10.953],
    [29.741, 189.937, 85.615, 34.079],
    [244.88, 240.8, 66.71, 4.51],
    [[232, 72, "volume"], [232, 100, "brightness"], [232, 125, "tune"], [235, 153, "power"]],
  ],
  "800-ntsc-monitor": [
    [106.776, 40.84, 98.684, 114.74],
    [83.78, 229.327, 122.965, 26.213],
    [216.189, 229.797, 16.115, 21.7],
    [90.444, 201.723, 65.394, 29.024],
    [270.04, 188.95, 45.0, 6.73],
    [[222.829, 51.211, "volume"], [222.829, 77.465, "brightness"], [222.829, 103.395, "colour"], [222.829, 129.325, "contrast"], [222.434, 154.931, "standby"]],
  ],
  "800-ntsc-tv": [
    [109, 35, 83, 108],
    [84.781, 218.59, 112.137, 33.528],
    [205.235, 219.178, 15.466, 27.665],
    [93.189, 184.93, 57.893, 35.437],
    [267.62, 205.11, 33.5, 6.71],
    [[216, 46, "volume"], [216, 79, "tune"], [218, 104, "power"]],
  ],
  "800-pal-monitor": [
    [121, 22, 86, 106],
    [82.445, 219.956, 124.195, 31.693],
    [215.923, 220.516, 17.02, 26.188],
    [90.228, 187.499, 65.096, 34.152],
    [279.22, 192.31, 37.99, 6.69],
    [[163, 156, "volume"], [175, 156, "brightness"], [187, 156, "contrast"], [204, 156, "power"]],
  ],
  "800-pal-tv": [
    [102, 29, 97, 121],
    [83.872, 220.634, 109.078, 32.058],
    [200.446, 221.189, 15.767, 26.412],
    [92.517, 189.148, 55.557, 33.168],
    [272.06, 227.73, 41.65, 7.0],
    [[224, 53, "tune"], [221, 125, "volume"], [227, 150, "power"]],
  ],
  "800xl-ntsc-monitor": [
    [106, 32, 95, 118],
    [78.371, 220.807, 149.541, 46.406],
    [236.652, 219.857, 13.236, 47.868],
    [82.017, 203.431, 25.078, 6.138],
    [270.67, 195.54, 45.5, 6.1],
    [[219, 44, "volume"], [219, 68, "brightness"], [219, 91, "contrast"], [219, 113, "colour"], [219, 154, "power"]],
  ],
  "800xl-ntsc-tv": [
    [110, 33, 93, 123],
    [66.214, 216.738, 146.478, 42.536],
    [220.179, 215.876, 14.412, 43.871],
    [69.861, 201.019, 24.308, 5.539],
    [266.05, 225.78, 47.88, 6.23],
    [[223, 43, "tune"], [223, 76, "volume"], [222, 100, "brightness"], [222, 120, "contrast"], [224, 159, "power"]],
  ],
  "800xl-pal-monitor": [
    [107, 26, 94, 122],
    [78.422, 214.814, 139.759, 41.203],
    [226.276, 213.964, 12.41, 42.503],
    [80.701, 199.206, 23.458, 5.525],
    [267.74, 194.27, 50.15, 6.17],
    [[221, 47, "settings"], [221, 79, "volume"], [221, 100, "brightness"], [221, 122, "contrast"], [221, 148, "power"]],
  ],
  "800xl-pal-tv": [
    [112, 32, 86, 110],
    [77.879, 203.324, 146.637, 43.716],
    [231.555, 202.431, 14.956, 45.092],
    [80.016, 186.992, 24.313, 5.767],
    [267.56, 165.97, 47.97, 6.02],
    [[216, 49, "tune"], [216, 124, "volume"], [216, 143, "power"]],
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

// Scene landmarks use the same 330 by 305 reference grid regardless of source aspect.
// Each row contains glass, keyboard, console switches, badge, drive slot and dial centres.
export const sceneMaps = {
  "130xe-ntsc-monitor": [
    [113.162, 13.06, 104.403, 130.424],
    [95.232, 221.032, 139.741, 41.215],
    [166.972, 207.703, 70.755, 10.346],
    [86.776, 188.596, 75.61, 32.389],
    [243.55, 219.51, 71.79, 4.69],
    [[229.265, 124.346, "volume"], [229.51, 143.455, "contrast"]],
  ],
  "130xe-ntsc-tv": [
    [102.071, 37.077, 94.435, 119.553],
    [84.716, 224.459, 148.284, 40.379],
    [160.337, 211.137, 75.95, 10.352],
    [73.636, 191.811, 81.487, 32.602],
    [238.95, 217.75, 75.79, 4.73],
    [[222.323, 30.831, "volume"], [222.557, 60.091, "tune"], [222.787, 102.418, "tune"]],
  ],
  "130xe-pal-monitor": [
    [101.183, 21.498, 122.085, 136.545],
    [88.576, 222.363, 136.143, 43.229],
    [158.461, 208.325, 69.169, 10.899],
    [80.036, 188.153, 73.936, 34.16],
    [245.19, 225.64, 70.36, 4.67],
    [],
  ],
  "130xe-pal-tv": [
    [109.914, 29.801, 90.156, 102.417],
    [34.658, 224.065, 161.316, 44.614],
    [119.706, 209.938, 80.871, 10.953],
    [29.741, 189.937, 85.615, 34.079],
    [227.83, 239.85, 85.48, 4.69],
    [[226.609, 31.932, "volume"], [216.473, 51.059, "contrast"], [226.609, 49.097, "tint"], [216.899, 68.28, "aft"], [226.609, 67.487, "colour"], [223.25, 127.817, "tune"]],
  ],
  "800-ntsc-monitor": [
    [108.864, 17.599, 107.99, 134.905],
    [83.78, 229.327, 122.965, 26.213],
    [216.189, 229.797, 16.115, 21.7],
    [90.444, 201.723, 65.394, 29.024],
    [252.46, 212.02, 61.03, 7.72],
    [[228.956, 132.709, "volume"], [229.209, 152.474, "contrast"]],
  ],
  "800-ntsc-tv": [
    [106.93, 34.723, 87.733, 111.069],
    [84.781, 218.59, 112.137, 33.528],
    [205.235, 219.178, 15.466, 27.665],
    [93.189, 184.93, 57.893, 35.437],
    [257.88, 214.89, 56.54, 7.45],
    [[218.648, 28.92, "volume"], [218.866, 56.104, "tune"], [219.08, 95.427, "tune"]],
  ],
  "800-pal-monitor": [
    [106.035, 24.638, 116.407, 130.194],
    [82.445, 219.956, 124.195, 31.693],
    [215.923, 220.516, 17.02, 26.188],
    [90.228, 187.499, 65.096, 34.152],
    [250.6, 211.03, 62.58, 7.82],
    [],
  ],
  "800-pal-tv": [
    [119.638, 29.464, 77.932, 101.219],
    [83.872, 220.634, 109.078, 32.058],
    [200.446, 221.189, 15.767, 26.412],
    [92.517, 189.148, 55.557, 33.168],
    [258.33, 223.63, 56.17, 7.43],
    [[220.51, 31.57, "volume"], [211.748, 50.474, "contrast"], [220.51, 48.534, "tint"], [212.116, 67.493, "aft"], [220.51, 66.709, "colour"], [217.606, 126.334, "tune"]],
  ],
  "800xl-ntsc-monitor": [
    [106.745, 11.757, 107.23, 133.955],
    [78.371, 220.807, 149.541, 46.406],
    [236.652, 219.857, 13.236, 47.868],
    [82.017, 203.431, 25.078, 6.138],
    [244.94, 206.96, 70.38, 6.69],
    [[225.991, 126.056, "volume"], [226.243, 145.682, "contrast"]],
  ],
  "800xl-ntsc-tv": [
    [103.589, 37.692, 97.481, 123.41],
    [66.214, 216.738, 146.478, 42.536],
    [220.179, 215.876, 14.412, 43.871],
    [69.861, 201.019, 24.308, 5.539],
    [244.12, 218.01, 71.1, 6.71],
    [[227.72, 31.245, "volume"], [227.962, 61.448, "tune"], [228.199, 105.142, "tune"]],
  ],
  "800xl-pal-monitor": [
    [105.531, 22.377, 117.41, 131.315],
    [78.422, 214.814, 139.759, 41.203],
    [226.276, 213.964, 12.41, 42.503],
    [80.701, 199.206, 23.458, 5.525],
    [249.21, 209.28, 66.68, 6.54],
    [],
  ],
  "800xl-pal-tv": [
    [128.141, 35.244, 65.198, 90.574],
    [77.879, 203.324, 146.637, 43.716],
    [231.555, 202.431, 14.956, 45.092],
    [80.016, 186.992, 24.313, 5.767],
    [244.2, 206.56, 71.03, 6.71],
    [[212.531, 37.129, "volume"], [205.201, 54.044, "contrast"], [212.531, 52.308, "tint"], [205.509, 69.274, "aft"], [212.531, 68.572, "colour"], [210.101, 121.926, "tune"]],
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

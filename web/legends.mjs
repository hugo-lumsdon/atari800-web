// Printed faces on the original 800. Keep the input names independent of
// the two-line legends and the Fuji symbol on the inverse-video key.
const legends = new Map([
  ["-", ["↑ −", "_"]], ["=", ["↓ |", "="]],
  ["+", ["← \\", "+"]], ["*", ["→ ^", "*"]],
  [",", ["[", ","]], [".", ["]", "."]], ["/", ["?", "/"]],
  [";", [":", ";"]], ["Inverse", []],
  ["Caps", ["CAPS", "LOWR"]], ["Return", ["RETURN"]],
  ["Ctrl", ["CTRL"]], ["Tab", ["CLR", "SET", "TAB"]],
  ["Shift", ["SHIFT"]], ["Esc", ["ESC"]],
  ["1", ["!", "1"]], ["2", ['"', "2"]], ["3", ["#", "3"]],
  ["4", ["$", "4"]], ["5", ["%", "5"]], ["6", ["&", "6"]],
  ["7", ["'", "7"]], ["8", ["@", "8"]], ["9", ["(", "9"]], ["0", [")", "0"]],
]);

export function hasLegend(button) {
  return legends.has(button.textContent);
}

// Inverse legends have dark ink inside a light lozenge.
function inverse(ctx, text, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = "#fff1db";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 1.3);
  ctx.fill();
  ctx.fillStyle = "#30241e";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + w / 2, y + h / 2 + 0.35);
  ctx.restore();
}

// Draw in native photo coordinates on a supersampled button surface.
// Retain the photographed sidewalls, rim and skirt around the printing.
export function drawLegend(ctx, name, width, height) {
  const lines = legends.get(name);
  const ink = "#fff1db";
  const centre = width / 2;
  // Continue a clean strip from the same button across its printing.
  // This retains the row-specific shading and avoids a flat backing box.
  const scale = ctx.canvas.width / width;
  const h = Math.min(height - 1, 16);
  const half = { Tab: 20, Ctrl: 16, Return: 26, Caps: 15, Shift: 21, Esc: 12 }[name] ?? 9;
  ctx.drawImage(ctx.canvas, (centre - half - 1) * scale, scale, scale, h * scale,
    centre - half, 1, half * 2, h);
  // The original 800 has a second outline inside two wide keys.
  // Follow the sloping outer bevel while covering the inner line.
  if (name === "Caps" || name === "Return") {
    const left = name === "Caps";
    const offset = left ? 2 : width - 6;
    const sample = left ? 12 : width - 16;
    for (let row = 1; row < 18; row++) {
      const edge = offset + row * 4 / 19;
      const start = left ? edge : sample;
      ctx.drawImage(ctx.canvas, sample * scale, row * scale, scale, scale,
        start, row, Math.abs(sample - edge), 1);
    }
  }
  ctx.fillStyle = ink;
  ctx.translate(centre, 9.5);
  ctx.scale(0.88, 0.86);
  ctx.filter = "blur(1.25px)";
  ctx.textAlign = "center";
  if (name === "Caps") {
    ctx.font = "bold 8px Arial, sans-serif";
    ctx.fillText(lines[0], -0.4, -1.5);
    ctx.fillText(lines[1], 0.4, 7);
    return;
  }
  if (lines.length === 1 && name !== "Ctrl") {
    ctx.font = "bold 10px Arial, sans-serif";
    ctx.fillText(lines[0], 0, 3.5);
    return;
  }
  if (name === "Ctrl") {
    ctx.font = "bold 8px Arial, sans-serif";
    inverse(ctx, "CTRL", -15, -5.5, 30, 11);
    return;
  }
  if (name === "Tab") {
    ctx.font = "bold 7px Arial, sans-serif";
    inverse(ctx, "CLR", -19, -9, 19, 8);
    ctx.fillText("SET", 10, -2);
    ctx.fillText("TAB", 0, 6);
    return;
  }
  if (!lines.length) {
    // The three strokes flare at the base, with a gap on each side.
    ctx.fillRect(-0.8, -5, 1.6, 10);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(1.6, -5);
      ctx.lineTo(3.2, -5);
      ctx.bezierCurveTo(3.2, 0, 4, 2, 7, 3.4);
      ctx.lineTo(7, 5);
      ctx.bezierCurveTo(2.6, 3.5, 1.6, 1, 1.6, -5);
      ctx.fill();
      ctx.restore();
    }
    return;
  }
  ctx.textAlign = "center";
  ctx.font = "bold 9px Arial, sans-serif";
  if (lines[0].includes(" ")) {
    const [arrow, mark] = lines[0].split(" ");
    inverse(ctx, arrow, -9, -8, 10, 8);
    ctx.fillText(mark, 5, -1);
  } else {
    ctx.fillText(lines[0], 0, -1);
  }
  if (name === "-") ctx.fillRect(-3.5, 4.5, 7, 1.3);
  else ctx.fillText(lines[1], 0, name === "," || name === ";" ? 5 : 7);
}

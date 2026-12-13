import { el, canvas, consoleKeys } from "./elements.mjs";
import { place, placeKeyCap } from "./scene-geometry.mjs";
import { showKeyTravel } from "./photo-feedback.mjs";

const keys = new Set(),
  typed = [];
const directions = { ArrowUp: 1, ArrowDown: 2, ArrowLeft: 4, ArrowRight: 8 };
const special = {
  ArrowUp: 0x8e,
  ArrowDown: 0x8f,
  ArrowLeft: 0x86,
  ArrowRight: 0x87,
};
const cursorCaps = { ArrowUp: "-", ArrowDown: "=", ArrowLeft: "+", ArrowRight: "*" };
const ascii = { Enter: 10, Backspace: 8, Tab: 9, Escape: 27, Delete: 127 };
const hostConsole = { F2: 4, F3: 2, F4: 1, F5: 8, F6: 16 };

// Latch console presses until the next emulated frame, even for a quick tap.

export function createKeyboard(acceptsInput) {
  // Break is a POKEY interrupt. Deliver the press on the next emulated frame,
  // before any buffered typing, including on a keyboard without a Pause key.
  const breakBit = 32;
  const isBreak = (event) =>
    event.code === "Pause" ||
    event.code === "F7" ||
    event.key === "Break" ||
    event.key === "Cancel";
  function interruptProgram() {
    typed.length = 0;
    pendingPanel |= breakBit;
  }
  let keyDelay = 0;
  let heldPanel = 0,
    pendingPanel = 0;
  function bindConsoleKey(key) {
    const bit = Number(key.dataset.bit);
    key.onpointerdown = (event) => {
      event.preventDefault();
      key.setPointerCapture(event.pointerId);
      key.classList.add("down");
      heldPanel |= bit;
      pendingPanel |= bit;
    };
    key.onlostpointercapture = () => {
      heldPanel &= ~bit;
      key.classList.remove("down");
    };
    key.onclick = (event) => {
      if (!event.detail) pendingPanel |= bit;
      canvas.focus();
    };
  }
  for (const key of consoleKeys.children) bindConsoleKey(key);

  const keyRows = [
    "Esc 1 2 3 4 5 6 7 8 9 0 < > Backspace Break",
    "Tab Q W E R T Y U I O P - = Return",
    "Ctrl A S D F G H J K L ; + * Caps",
    "Shift Z X C V B N M , . / Shift Inverse",
    "Space",
  ];
  // Atari matrix positions from akey.h. Both cores accept the Shift and
  // Control bits directly, including for editing keys with no ASCII form.
  const matrix = {
    Esc: 0x1c, Backspace: 0x34, Tab: 0x2c, Return: 0x0c, Space: 0x21,
    Caps: 0x3c, Inverse: 0x27,
    "<": 0x36, ">": 0x37, "-": 0x0e, "=": 0x0f, ";": 0x02,
    "+": 0x06, "*": 0x07, ",": 0x20, ".": 0x22, "/": 0x26,
  };
  function bindRow(labels, codes) {
    [...labels].forEach((label, i) => { matrix[label] = codes[i]; });
  }
  bindRow("1234567890", [31, 30, 26, 24, 29, 27, 51, 53, 48, 50]);
  bindRow("QWERTYUIOP", [47, 46, 42, 40, 45, 43, 11, 13, 8, 10]);
  bindRow("ASDFGHJKL", [63, 62, 58, 56, 61, 57, 1, 5, 0]);
  bindRow("ZXCVBNM", [23, 22, 18, 16, 21, 35, 37]);
  let virtualShift = false,
    virtualCtrl = false;

  function paintModifiers() {
    for (const key of el("keyboard").querySelectorAll("[aria-pressed]"))
      key.setAttribute(
        "aria-pressed",
        key === virtualShift || key === virtualCtrl,
      );
  }
  function typeCap(label, shift, control) {
    if (label === "Break") interruptProgram();
    else {
      const code = matrix[label] | (shift ? 0x40 : 0) | (control ? 0x80 : 0);
      // Unmodified L has matrix code zero, reserved for key release.
      typed.push([code ? 0 : 108, code, 0]);
    }
    virtualCtrl = virtualShift = false;
  }

  for (const row of keyRows) {
    const line = document.createElement("div");
    line.className = "keyrow";
    for (const label of row.split(" ")) {
      const key = document.createElement("button");
      key.textContent = label;
      if (label.length > 1) key.className = "wide";
      if (label === "Shift" || label === "Ctrl")
        key.setAttribute("aria-pressed", "false");
      key.onclick = (event) => {
        if (!acceptsInput()) return;
        if (label === "Shift")
          virtualShift = virtualShift ? false : event.currentTarget;
        else if (label === "Ctrl")
          virtualCtrl = virtualCtrl ? false : event.currentTarget;
        else {
          typeCap(label, virtualShift || event.shiftKey, virtualCtrl || event.ctrlKey);
        }
        paintModifiers();
        canvas.focus();
      };
      line.append(key);
    }
    el("keyboard").append(line);
  }
  // Keep focus on the canvas between clicks. Blurring it discards queued
  // keystrokes before the next emulator frame can consume them.
  el("keyboard").onmousedown = event => event.preventDefault();

  const keyTemplates = new Map();
  for (const key of el("keyboard").querySelectorAll("button"))
    keyTemplates.set(key.textContent, key);

  function mapPhotoKeys(outlines) {
    const keyboard = el("keyboard");
    keyboard.replaceChildren();
    virtualShift = virtualCtrl = false;
    for (const duplicate of consoleKeys.querySelectorAll("[data-duplicate]"))
      duplicate.remove();
    for (const key of consoleKeys.children) key.hidden = true;
    for (const [name, points] of outlines) {
      let key = Array.from(consoleKeys.children).find(
        (k) => k.textContent === name,
      );
      if (key) {
        // Duplicate caps in a photograph share the underlying console input.
        if (!key.hidden) {
          key = key.cloneNode(true);
          key.dataset.duplicate = "";
          consoleKeys.append(key);
          bindConsoleKey(key);
        }
        key.hidden = false;
        const shortcut = Object.keys(hostConsole).find(
          (k) => hostConsole[k] === Number(key.dataset.bit),
        );
        key.setAttribute("aria-label", name + " (" + shortcut + ")");
      } else {
        const template = keyTemplates.get(name);
        if (!template) continue;
        key = template.cloneNode(false);
        key.textContent = name;
        key.onclick = template.onclick;
        keyboard.append(key);
      }
      // The next row occludes the key skirt. Stop at that row in this photo.
      // A staggered key can meet two caps below it, or have its
      // centre over a gap. Check the full width of the front edge.
      const [tl, , br, bl] = points;
      const front = Math.max(br[1], bl[1]);
      let nextTop = Infinity;
      for (const [, [left, right]] of outlines) {
        if (left[1] <= (tl[1] + front) / 2) continue;
        if (right[0] <= bl[0] || left[0] >= br[0]) continue;
        nextTop = Math.min(nextTop, left[1], right[1]);
      }
      placeKeyCap(key, points, nextTop - front);
    }
    for (const layer of [keyboard, consoleKeys]) place(layer, [0, 0, 330, 305]);
  }

  function clearInput() {
    for (const key of consoleKeys.children) key.classList.remove("down");
    for (const key of el("keyboard").querySelectorAll(".down")) {
      delete key.dataset.host;
      key.classList.remove("down");
    }
    keys.clear();
    keyDelay = 0;
    typed.length = 0;
    heldPanel = pendingPanel = 0;
  }
  el("inputMode").onchange = () => {
    clearInput();
    el("mapping").hidden = el("inputMode").value !== "joystick";
    if (acceptsInput()) canvas.focus();
  };
  canvas.onkeydown = (e) => {
    if (!acceptsInput() || e.metaKey || e.altKey) return;
    if (isBreak(e)) {
      e.preventDefault();
      if (!e.repeat) interruptProgram();
      for (const cap of el("keyboard").querySelectorAll("button")) {
        if (cap.textContent === "Break") cap.classList.add("down");
      }
      return;
    }
    const bit = hostConsole[e.code];
    if (bit) {
      const key = consoleKeys.querySelector('[data-bit="' + bit + '"]');
      if (!key.hidden) {
        e.preventDefault();
        if (!e.repeat) {
          heldPanel |= bit;
          pendingPanel |= bit;
          key.classList.add("down");
          showKeyTravel(key);
        }
      }
      return;
    }
    const keyboardMode = el("inputMode").value === "keyboard";
    const cursor = keyboardMode && cursorCaps[e.key];
    const legends = cursor ? ["Ctrl", cursor] : [
      { Enter: "Return", Escape: "Esc", Control: "Ctrl", " ": "Space", CapsLock: "Caps" }[e.key]
        || (e.code.startsWith("Digit") ? e.code.slice(5) : "")
        || (e.key.length === 1 ? e.key.toUpperCase() : e.key),
    ];
    for (const legend of legends) {
      const matches = Array.from(el("keyboard").querySelectorAll("button"))
        .filter((key) => key.textContent === legend);
      const cap = e.code === "ShiftRight" ? matches.at(-1) : matches[0];
      if (!cap) continue;
      cap.classList.add("down");
      if (!e.repeat) showKeyTravel(cap);
      const owners = new Set((cap.dataset.host || "").split(" ").filter(Boolean));
      owners.add(e.code);
      cap.dataset.host = [...owners].join(" ");
    }
    if (
      el("inputMode").value === "joystick" &&
      (e.code in directions || e.code === "Space")
    ) {
      keys.add(e.code);
    } else if (
      (virtualShift || virtualCtrl || e.ctrlKey || (e.shiftKey && e.key.length > 1)) &&
      Object.hasOwn(matrix, legends[0])
    ) {
      // A latched photo modifier also applies to the next physical Atari key.
      typeCap(legends[0], virtualShift || e.shiftKey, virtualCtrl || e.ctrlKey);
      paintModifiers();
    } else {
      const ch =
        ascii[e.key] ||
        (e.key.length === 1 && e.key.charCodeAt(0) < 128
          ? e.key.charCodeAt(0)
          : 0);
      const raw = special[e.key] || (e.key === "CapsLock" ? matrix.Caps : 0);
      if (!ch && !raw) return;
      typed.push([ch, raw, Number(e.ctrlKey)]);
    }
    e.preventDefault();
  };
  canvas.onkeyup = (e) => {
    keys.delete(e.code);
    if (isBreak(e)) {
      for (const cap of el("keyboard").querySelectorAll("button.down")) {
        if (cap.textContent === "Break") cap.classList.remove("down");
      }
      return;
    }
    if (hostConsole[e.code]) {
      heldPanel &= ~hostConsole[e.code];
      consoleKeys
        .querySelector('[data-bit="' + hostConsole[e.code] + '"]')
        .classList.remove("down");
    }
    for (const key of el("keyboard").querySelectorAll(".down"))
      {
        const owners = (key.dataset.host || "").split(" ").filter((code) => code && code !== e.code);
        key.dataset.host = owners.join(" ");
        if (!owners.length) key.classList.remove("down");
      }
  };
  canvas.onblur = clearInput;

  window.addEventListener("blur", () => {
    clearInput();
    virtualShift = virtualCtrl = false;
    paintModifiers();
  });

  function step(emu) {
    let stick = 0;
    for (const key of keys) stick |= directions[key] || 0;
    // Only pace queued typing. Panel buttons and joystick still run every field.
    const input = keyDelay ? undefined : typed.shift();
    if (keyDelay) keyDelay--;
    if (input) keyDelay = (emu.keyInterval ?? 2) - 1;
    emu.step(
      stick,
      keys.has("Space"),
      ...(input || [0, 0, 0]),
      pendingPanel | (heldPanel & ~8),
    );
    pendingPanel = 0;
  }
  return { mapPhotoKeys, clearInput, step };
}

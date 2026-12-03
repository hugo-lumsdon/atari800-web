import { el, canvas, consoleKeys } from "./elements.mjs";
import { place, placeKeyCap } from "./scene-geometry.mjs";
import { showKeyTravel } from "./photo-feedback.mjs";
import { keyboardAction, atariKeyCodes } from "./atari-keys.mjs";

const keys = new Set(),
  typed = [];
const directions = { ArrowUp: 1, ArrowDown: 2, ArrowLeft: 4, ArrowRight: 8 };
const special = {
  ArrowUp: 0x8e,
  ArrowDown: 0x8f,
  ArrowLeft: 0x86,
  ArrowRight: 0x87,
};
const cursorCaps = {
  ArrowUp: "-",
  ArrowDown: "=",
  ArrowLeft: "+",
  ArrowRight: "*",
};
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
  let heldPanel = 0,
    pendingPanel = 0;
  let controllerBindings = {};
  let virtualStick = 0,
    virtualFire = 0,
    pendingFire = 0,
    pendingCode = 0;
  const heldCodes = new Map();

  function bindControllerKey(key, binding) {
    const updateStick = (event) => {
      const box = key.getBoundingClientRect();
      const x = (event.clientX - box.x) / box.width - 0.5;
      const y = (event.clientY - box.y) / box.height - 0.5;
      virtualStick =
        (x < -0.12 ? 4 : x > 0.12 ? 8 : 0) | (y < -0.12 ? 1 : y > 0.12 ? 2 : 0);
      key.style.setProperty("--travel-x", x * 12 + "%");
      key.style.setProperty("--travel-y", y * 12 + "%");
    };
    key.onpointerdown = (event) => {
      if (!acceptsInput()) return;
      event.preventDefault();
      key.setPointerCapture(event.pointerId);
      key.classList.add("down");
      if (binding.kind === "keycode") {
        heldCodes.set(key, binding.code);
        pendingCode = binding.code;
      } else if (binding.kind === "fire") {
        virtualFire |= binding.bit;
        pendingFire |= binding.bit;
      } else if (binding.kind === "stick") updateStick(event);
    };
    key.onpointermove = (event) => {
      if (binding.kind === "stick" && key.hasPointerCapture(event.pointerId))
        updateStick(event);
    };
    key.onlostpointercapture = () => {
      heldCodes.delete(key);
      if (binding.kind === "fire") virtualFire &= ~binding.bit;
      if (binding.kind === "stick") virtualStick = 0;
      key.classList.remove("down");
      canvas.focus();
    };
    key.onclick = (event) => {
      if (!event.detail && acceptsInput()) {
        if (binding.kind === "keycode") pendingCode = binding.code;
        if (binding.kind === "fire") pendingFire |= binding.bit;
      }
      canvas.focus();
    };
  }
  function bindConsoleKey(key) {
    const bit = Number(key.dataset.bit);
    key.onpointerdown = (event) => {
      event.preventDefault();
      key.setPointerCapture(event.pointerId);
      key.classList.add("down");
      if (bit === 16) {
        pendingCode = keyboardAction(
          "Help",
          Boolean(virtualShift),
          Boolean(virtualCtrl),
        )[1];
        heldCodes.set(key, pendingCode);
        virtualShift = virtualCtrl = false;
        paintModifiers();
      } else {
        heldPanel |= bit;
        pendingPanel |= bit;
      }
    };
    key.onlostpointercapture = () => {
      heldPanel &= ~bit;
      heldCodes.delete(key);
      key.classList.remove("down");
    };
    key.onclick = (event) => {
      if (!event.detail) {
        if (bit === 16) {
          pendingCode = keyboardAction(
            "Help",
            Boolean(virtualShift),
            Boolean(virtualCtrl),
          )[1];
          virtualShift = virtualCtrl = false;
          paintModifiers();
        } else pendingPanel |= bit;
      }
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
  const rawKey = { Caps: atariKeyCodes.Caps, Inverse: atariKeyCodes.Inverse };
  let virtualShift = false,
    virtualCtrl = false;

  function paintModifiers() {
    for (const key of el("keyboard").querySelectorAll("[aria-pressed]"))
      key.setAttribute(
        "aria-pressed",
        key === virtualShift || key === virtualCtrl,
      );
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
          if (label === "Break") interruptProgram();
          else
            typed.push(
              keyboardAction(
                label,
                Boolean(virtualShift),
                Boolean(virtualCtrl),
              ),
              [0, 0, 0],
            );
          virtualCtrl = virtualShift = false;
        }
        paintModifiers();
        canvas.focus();
      };
      line.append(key);
    }
    el("keyboard").append(line);
  }
  const keyTemplates = new Map();
  for (const key of el("keyboard").querySelectorAll("button"))
    keyTemplates.set(key.textContent, key);

  function mapPhotoKeys(outlines, bindings = {}) {
    clearInput();
    controllerBindings = bindings;
    const keyboard = el("keyboard");
    keyboard.replaceChildren();
    virtualShift = virtualCtrl = false;
    for (const duplicate of consoleKeys.querySelectorAll("[data-duplicate]"))
      duplicate.remove();
    for (const key of consoleKeys.children) key.hidden = true;
    for (const [name, points] of outlines) {
      let key =
        !bindings[name] &&
        Array.from(consoleKeys.children).find((k) => k.textContent === name);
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
        const label =
          name === "Reset" && el("stage").dataset.scene.startsWith("800-")
            ? "System Reset"
            : name;
        key.setAttribute("aria-label", label + " (" + shortcut + ")");
      } else {
        const template = bindings[name]
          ? document.createElement("button")
          : keyTemplates.get(name);
        if (!template) continue;
        key = template.cloneNode(false);
        key.textContent = name;
        key.onclick = template.onclick;
        if (bindings[name]) bindControllerKey(key, bindings[name]);
        keyboard.append(key);
      }
      // The next row occludes the key skirt. Stop at that row in this photo.
      const x = (points[0][0] + points[1][0]) / 2;
      const rim = Math.max(points[2][1], points[3][1]);
      const nextRow = outlines
        .filter(
          ([, corners]) =>
            corners[0][1] > (points[0][1] + rim) / 2 &&
            corners[0][0] <= x &&
            corners[1][0] >= x,
        )
        .map(([, corners]) => corners[0][1]);
      placeKeyCap(key, points, Math.min(...nextRow) - rim);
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
    typed.length = 0;
    heldPanel = pendingPanel = 0;
    virtualStick = virtualFire = pendingFire = pendingCode = 0;
    heldCodes.clear();
  }
  el("inputMode").onchange = () => {
    clearInput();
    el("mapping").hidden = el("inputMode").value !== "joystick";
    if (acceptsInput()) canvas.focus();
  };
  canvas.onkeydown = (e) => {
    if (!acceptsInput() || e.metaKey || e.altKey) return;
    if (el("machine").value === "5200") {
      const name =
        {
          Enter: "Start",
          F4: "Start",
          KeyP: "Pause",
          Pause: "Pause",
          F3: "Pause",
          F5: "Reset",
          Space: "Fire",
          KeyX: "Second fire",
        }[e.code] || e.key;
      const binding = controllerBindings[name];
      const code =
        { Start: 0x39, Pause: 0x31, Reset: 0x29 }[name] || binding?.code;
      if (e.code in directions || binding?.kind === "fire") keys.add(e.code);
      else if (code) {
        heldCodes.set(e.code, code);
        if (!e.repeat) pendingCode = code;
      } else return;
      e.preventDefault();
      for (const cap of el("keyboard").querySelectorAll("button")) {
        if (cap.textContent === name) {
          cap.classList.add("down");
          cap.dataset.host = e.code;
          if (!e.repeat) showKeyTravel(cap);
        }
      }
      return;
    }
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
          if (bit === 16) {
            pendingCode = keyboardAction("Help", e.shiftKey, e.ctrlKey)[1];
            heldCodes.set(e.code, pendingCode);
          } else {
            heldPanel |= bit;
            pendingPanel |= bit;
          }
          key.classList.add("down");
          showKeyTravel(key);
        }
      }
      return;
    }
    const keyboardMode = el("inputMode").value === "keyboard";
    const cursor = keyboardMode && cursorCaps[e.key];
    const legends = cursor
      ? ["Ctrl", cursor]
      : [
          {
            Enter: "Return",
            Escape: "Esc",
            Control: "Ctrl",
            " ": "Space",
            CapsLock: "Caps",
          }[e.key] ||
            (e.code.startsWith("Digit") ? e.code.slice(5) : "") ||
            (e.key.length === 1 ? e.key.toUpperCase() : e.key),
        ];
    for (const legend of legends) {
      const matches = Array.from(
        el("keyboard").querySelectorAll("button"),
      ).filter((key) => key.textContent === legend);
      const cap = e.code === "ShiftRight" ? matches.at(-1) : matches[0];
      if (!cap) continue;
      cap.classList.add("down");
      if (!e.repeat) showKeyTravel(cap);
      const owners = new Set(
        (cap.dataset.host || "").split(" ").filter(Boolean),
      );
      owners.add(e.code);
      cap.dataset.host = [...owners].join(" ");
    }
    if (
      el("inputMode").value === "joystick" &&
      (e.code in directions || e.code === "Space")
    ) {
      keys.add(e.code);
    } else {
      const physical = {
        Enter: "Return",
        Backspace: "Backspace",
        Tab: "Tab",
        Escape: "Esc",
        " ": "Space",
        CapsLock: "Caps",
      }[e.key];
      const ch =
        ascii[e.key] ||
        (e.key.length === 1 && e.key.charCodeAt(0) < 128
          ? e.key.charCodeAt(0)
          : 0);
      const raw = special[e.key] || (e.key === "CapsLock" ? rawKey.Caps : 0);
      if (physical)
        typed.push(keyboardAction(physical, e.shiftKey, e.ctrlKey), [0, 0, 0]);
      else {
        if (!ch && !raw) return;
        typed.push(
          [ch, raw | (raw && e.shiftKey ? 0x40 : 0), Number(e.ctrlKey)],
          [0, 0, 0],
        );
      }
    }
    e.preventDefault();
  };
  canvas.onkeyup = (e) => {
    keys.delete(e.code);
    if (el("machine").value === "5200") {
      heldCodes.delete(e.code);
      for (const cap of el("keyboard").querySelectorAll("button")) {
        if (cap.dataset.host === e.code) {
          cap.classList.remove("down");
          delete cap.dataset.host;
        }
      }
      return;
    }
    if (isBreak(e)) {
      for (const cap of el("keyboard").querySelectorAll("button.down")) {
        if (cap.textContent === "Break") cap.classList.remove("down");
      }
      return;
    }
    if (hostConsole[e.code]) {
      heldCodes.delete(e.code);
      heldPanel &= ~hostConsole[e.code];
      consoleKeys
        .querySelector('[data-bit="' + hostConsole[e.code] + '"]')
        .classList.remove("down");
    }
    for (const key of el("keyboard").querySelectorAll(".down")) {
      const owners = (key.dataset.host || "")
        .split(" ")
        .filter((code) => code && code !== e.code);
      key.dataset.host = owners.join(" ");
      if (!owners.length) key.classList.remove("down");
    }
  };
  canvas.onblur = clearInput;

  window.addEventListener("blur", clearInput);

  function step(emu) {
    let stick = virtualStick;
    for (const key of keys) stick |= directions[key] || 0;
    emu._step(
      stick,
      Number(keys.has("Space")) |
        (keys.has("KeyX") ? 2 : 0) |
        virtualFire |
        pendingFire,
      ...(typed.shift() || [
        0,
        pendingCode || [...heldCodes.values()].at(-1) || 0,
        Number(Boolean(virtualCtrl)) | (virtualShift ? 2 : 0),
      ]),
      pendingPanel | (heldPanel & ~8),
    );
    pendingPanel = 0;
    pendingFire = pendingCode = 0;
  }
  return {
    mapPhotoKeys,
    clearInput,
    step,
    pressControllerKey: (code) => {
      if (acceptsInput()) pendingCode = code;
      canvas.focus();
    },
  };
}

import { canvas, el } from "./elements.mjs";

const actions = ["Up", "Down", "Left", "Right", "Fire"];
const defaults = [
  ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"],
  ["KeyW", "KeyS", "KeyA", "KeyD", "KeyF"],
];
const validKey = /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|Space|Enter|Comma|Period|Slash|Semicolon|Quote|Minus|Equal|BracketLeft|BracketRight|Backslash)$/;
const label = code => code.replace(/^(Key|Digit|Arrow)/, "");
const storage = "atari800.bindings.v1:" + new URL(".", location.href).pathname;

function readBindings() {
  try {
    const rows = JSON.parse(localStorage.getItem(storage));
    if (Array.isArray(rows) && rows.length === 2 && rows.every(row =>
      Array.isArray(row) && row.length === 5 && row.every(code =>
        typeof code === "string" && validKey.test(code))) && new Set(rows.flat()).size === 10)
      return rows;
  } catch { /* Storage is optional. */ }
  return defaults;
}

// Centres on the shared foreground for each model, measured at half size.
// Each tuple describes the shaft centre, top, base, width and fire button.
const positions = {
  xe: [111, 291, 366, 18, 82, 360],
  xl: [93, 294, 364, 17, 45, 370],
  "800": [115, 289, 350, 12, 80, 358],
};

export function positionStick(model) {
  const [x, top, base, width, fireX, fireY] = positions[model];
  const button = el("stickPhoto");
  const left = x - 70;
  const y = top - 6;
  Object.assign(button.style, {
    left: left / 836 * 100 + "%",
    top: y / 470.5 * 100 + "%",
    width: 130 / 836 * 100 + "%",
    height: 146 / 470.5 * 100 + "%",
  });
  const h = base - top;
  const sx = x - width / 2;
  const pos = px => px / (836 - width) * 100 + "% " + top / (470.5 - h) * 100 + "%";
  button.style.setProperty("--shaft-size", 83600 / width + "% " + 47050 / h + "%");
  button.style.setProperty("--shaft-pos", pos(sx));
  button.style.setProperty("--patch-pos", pos(sx - width - 1));
  button.style.setProperty("--shaft-mask", [6 / 146, (60 - width / 2) / 130, (140 - h) / 146, (70 - width / 2) / 130].map(v => v * 100 + "%").join(" "));
  const shaft = button.querySelector(".stickShaft");
  Object.assign(shaft.style, {
    left: (70 - width / 2) / 130 * 100 + "%",
    width: width / 130 * 100 + "%",
    top: 6 / 146 * 100 + "%",
    height: (base - top) / 146 * 100 + "%",
  });
  Object.assign(button.querySelector(".stickFire").style, {
    left: (fireX - left) / 130 * 100 + "%",
    top: (fireY - y) / 146 * 100 + "%",
  });
}

function pads() {
  try { return navigator.getGamepads?.() ?? []; }
  catch { return []; }
}

// Low nibble matches Atari PORTA. Bit 4 is fire. Ignore stick drift.
function readPad(pad) {
  if (!pad?.connected) return 0;
  const [x, y] = pad.axes;
  const pressed = i => pad.buttons[i]?.pressed;
  return (y < -0.45 || pressed(12) ? 1 : 0)
    | (y > 0.45 || pressed(13) ? 2 : 0)
    | (x < -0.45 || pressed(14) ? 4 : 0)
    | (x > 0.45 || pressed(15) ? 8 : 0)
    | (pressed(0) ? 16 : 0);
}

export function createControllers() {
  const modes = [el("inputMode"), el("inputMode2")];
  const dialog = el("controllers");
  const photo = el("stickPhoto");
  let bindings = readBindings();
  let draft, listening, animation;
  let last = -1;
  let usesPads = false;
  const held = new Set();

  function feedback(bits) {
    if (last === bits) return;
    last = bits;
    const dx = Number(!!(bits & 8)) - Number(!!(bits & 4));
    const dy = Number(!!(bits & 2)) - Number(!!(bits & 1));
    photo.style.setProperty("--tilt", dx * 10 + "deg");
    photo.style.setProperty("--reach", 1 - dy * 0.12);
    photo.classList.toggle("moving", !!(bits & 15));
    photo.classList.toggle("firing", !!(bits & 16));
  }

  function clear() {
    held.clear();
    feedback(0);
  }

  function source(select, port) {
    select.add(new Option(port ? "Off" : "Atari keyboard", "keyboard"));
    select.add(new Option("Keyboard joystick", "joystick"));
    for (let i = 0; i < 4; i++) select.add(new Option("Gamepad " + (i + 1), "pad" + i));
  }

  function conflict(selects) {
    const first = selects[0].value;
    return first.startsWith("pad") && first === selects[1].value;
  }

  function update() {
    clear();
    usesPads = modes.some(mode => mode.value.startsWith("pad"));
    detect();
    for (const [i, select] of modes.entries()) {
      for (const option of select.options)
        option.disabled = option.value.startsWith("pad") && option.value === modes[1 - i].value;
    }
    el("mapping").textContent = modes.map((mode, i) => mode.value === "joystick"
      ? "Port " + (i + 1) + " · " + bindings[i].map(label).join(" / ") : "").filter(Boolean).join(" · ");
  }

  modes.forEach((mode, i) => {
    source(mode, i);
    mode.addEventListener("change", update);
  });

  const rows = modes.map((_, port) => {
    const row = document.createElement("fieldset");
    row.innerHTML = '<legend>Port ' + (port + 1) + '</legend><select aria-label="Port ' +
      (port + 1) + ' source"></select><output></output><div class="bindings"></div>';
    el("ports").append(row);
    const select = row.querySelector("select");
    source(select, port);
    select.onchange = () => {
      refresh();
      if (select.value === "joystick") dialog.focus();
    };
    const buttons = actions.map((action, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", "Port " + (port + 1) + " " + action);
      button.onclick = () => {
        refresh();
        listening = { port, index };
        el("bindHint").textContent = "Press a key for " + action + ". Escape cancels.";
        button.textContent = action + " …";
      };
      row.querySelector(".bindings").append(button);
      return button;
    });
    return { select, buttons, output: row.querySelector("output") };
  });
  const selects = rows.map(row => row.select);

  function detect() {
    const devices = pads();
    const connected = [];
    for (let i = 0; i < 4; i++) {
      const name = "Gamepad " + (i + 1);
      const pad = devices[i];
      if (pad?.connected) connected.push(name + " · " + pad.id);
      for (const select of [...modes, ...selects]) {
        const option = select.options[i + 2];
        option.text = name + (pad?.connected ? " · connected" : " · offline");
        option.hidden = !pad?.connected && select.value !== option.value;
      }
    }
    el("padStatus").textContent = connected.join(" / ") ||
      (navigator.getGamepads ? "Press a button on a connected gamepad to detect it." : "Gamepads unavailable. Try HTTPS or localhost.");
  }

  function refresh() {
    listening = null;
    held.clear();
    const duplicate = conflict(selects);
    el("saveControllers").disabled = duplicate;
    el("bindHint").textContent = duplicate ? "Choose a different gamepad for each port." :
      "Click a key to reassign it. Gamepads use the D-pad or left stick and button 1.";
    rows.forEach(({ select, buttons }, port) => {
      buttons[0].parentElement.hidden = select.value !== "joystick";
      buttons.forEach((button, i) => {
        button.textContent = actions[i] + " · " + label(draft[port][i]);
      });
    });
  }

  function sample(mode, codes, devices) {
    if (mode.startsWith("pad")) return readPad(devices[Number(mode.slice(3))]);
    if (mode !== "joystick") return 0;
    let bits = 0;
    for (let i = 0; i < codes.length; i++) if (held.has(codes[i])) bits |= 1 << i;
    return bits;
  }

  function preview() {
    const devices = pads();
    rows.forEach(({ select, output }, port) => {
      const bits = sample(select.value, draft[port], devices);
      const text = actions.filter((_, i) => bits & (1 << i)).join(" + ") || "Neutral";
      if (output.value !== text) output.value = text;
    });
    animation = requestAnimationFrame(preview);
  }

  function open() {
    clear();
    draft = bindings.map(row => row.slice());
    selects.forEach((select, i) => { select.value = modes[i].value; });
    detect();
    refresh();
    dialog.showModal();
    dialog.focus();
    preview();
  }

  for (const id of ["stickPhoto", "quickInput", "setupInput"]) el(id).onclick = open;
  el("closeControllers").onclick = closeControllers;
  dialog.oncancel = event => {
    event.preventDefault();
    closeControllers();
  };
  el("resetBindings").onclick = () => {
    draft = defaults.map(row => row.slice());
    refresh();
  };

  // The native close event runs later and could clear fresh gameplay input.
  function closeControllers() {
    cancelAnimationFrame(animation);
    dialog.close();
    clear();
    if (!document.querySelector("dialog[open]")) canvas.focus();
  }

  dialog.onkeydown = event => {
    if (listening) {
      event.preventDefault();
      if (event.code === "Escape") return refresh();
      if (!validKey.test(event.code)) {
        el("bindHint").textContent = "Choose a letter, digit, arrow, punctuation, Enter or Space.";
        return;
      }
      const { port, index } = listening;
      // Swap assignments so one key never controls two players.
      const old = draft[port][index];
      for (const row of draft) {
        const previous = row.indexOf(event.code);
        if (previous >= 0) row[previous] = old;
      }
      draft[port][index] = event.code;
      refresh();
      dialog.focus();
    } else if (event.target === dialog &&
        draft.some((row, i) => selects[i].value === "joystick" && row.includes(event.code))) {
      event.preventDefault();
      held.add(event.code);
    }
  };
  dialog.onkeyup = e => held.delete(e.code);
  el("controllerForm").onsubmit = event => {
    event.preventDefault();
    if (conflict(selects)) return;
    bindings = draft;
    try { localStorage.setItem(storage, JSON.stringify(bindings)); } catch {}
    modes.forEach((mode, i) => { mode.value = selects[i].value; });
    modes[0].dispatchEvent(new Event("change", { bubbles: true }));
    closeControllers();
  };
  update();
  window.addEventListener("gamepadconnected", detect);
  window.addEventListener("gamepaddisconnected", detect);
  window.addEventListener("blur", clear);

  return {
    clear,
    release: code => held.delete(code),
    press(code) {
      if (!modes.some((mode, i) => mode.value === "joystick" && bindings[i].includes(code))) return false;
      held.add(code);
      return true;
    },
    poll() {
      if ((!held.size && !usesPads) || document.hidden || !document.hasFocus() ||
          dialog.open || el("panel").open || el("switchPanel").open) {
        feedback(0);
        return 0;
      }
      const devices = usesPads ? pads() : null;
      const first = sample(modes[0].value, bindings[0], devices);
      const second = sample(modes[1].value, bindings[1], devices);
      // There is one stick in the photograph. Give player one priority.
      feedback(first || second);
      return first | (second << 5);
    },
  };
}

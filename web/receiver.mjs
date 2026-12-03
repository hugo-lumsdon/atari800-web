import { el, tube, canvas, panel, consoleKeys } from "./elements.mjs";
import { place, placeOutline } from "./scene-geometry.mjs";
import { prepareScene, mountScene, previewPlacements } from "./photo-scene.mjs";
import { prepareFeedback, knobAngle } from "./photo-feedback.mjs";

// Bind the photographed hardware once. Changing machine swaps the image and its interaction map together.

export function createReceiver(mapPhotoKeys, customRoom = () => ({})) {
  const drivePower = el("drivePower");
  let driveOn = true;
  let connectedInput;
  let selectedInput;

  drivePower.onclick = () => {
    driveOn = !driveOn;
    drivePower.setAttribute("aria-pressed", String(driveOn));
    el("drivePowerLamp").classList.toggle("off", !driveOn);
    el("drive").disabled = !driveOn;
    document.dispatchEvent(new CustomEvent("drivepower", { detail: driveOn }));
  };

  let snowTimer = 0,
    snowFrame = 0,
    receiverAudio,
    hiss;

  function speakerLevel() {
    return Number(el("volume").value) / 100;
  }

  function tuneReceiver() {
    if (!el("scan").checked) return;
    const snow = el("snow"),
      ctx = snow.getContext("2d");
    const pixels = ctx.createImageData(snow.width, snow.height);
    const end = performance.now() + 330;
    clearTimeout(snowTimer);
    cancelAnimationFrame(snowFrame);
    snow.hidden = false;

    function paint(now) {
      const strength = Math.max(0, (end - now) / 330);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const value = Math.random() * 245;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
        pixels.data[i + 3] = 255;
      }
      ctx.putImageData(pixels, 0, 0);
      snow.style.opacity = String(Math.min(0.88, strength));
      if (now < end) snowFrame = requestAnimationFrame(paint);
      else snow.hidden = true;
    }
    paint(performance.now());
    snowTimer = setTimeout(() => {
      snow.hidden = true;
    }, 350);
    if (!receiverAudio) receiverAudio = new AudioContext();
    const ac = receiverAudio;
    ac.resume().catch(() => {});
    if (hiss) hiss.stop();
    const buffer = ac.createBuffer(
      1,
      Math.ceil(ac.sampleRate * 0.32),
      ac.sampleRate,
    );
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const noise = ac.createBufferSource(),
      gain = ac.createGain(),
      filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2700;
    filter.Q.value = 0.65;
    noise.buffer = buffer;
    gain.gain.setValueAtTime(0.12 * speakerLevel(), ac.currentTime);
    gain.gain.linearRampToValueAtTime(0, ac.currentTime + 0.32);
    noise.connect(filter).connect(gain).connect(ac.destination);
    noise.onended = () => {
      noise.disconnect();
      filter.disconnect();
      gain.disconnect();
      if (hiss === noise) hiss = null;
    };
    hiss = noise;
    noise.start();
  }

  function wireDial(dial, target) {
    const input = el(target);
    if (target.startsWith("input-")) {
      dial.onclick = () => {
        selectedInput = target;
        tube.classList.toggle("signal-off", selectedInput !== connectedInput);
        for (const selector of el("dials").querySelectorAll(
          '[data-control^="input-"]',
        )) {
          selector.setAttribute(
            "aria-pressed",
            String(selector.dataset.control === target),
          );
        }
        if (target === "input-tv") tuneReceiver();
        syncStandby();
      };
      return;
    }
    if (target === "aft") {
      dial.onclick = () => {
        dial.setAttribute(
          "aria-pressed",
          String(dial.getAttribute("aria-pressed") !== "true"),
        );
        if (selectedInput === "input-tv") tuneReceiver();
      };
      return;
    }
    if (target === "tune") {
      dial.onclick = () => {
        if (dial.dataset.motion === "turn") {
          dial.dataset.angle = String(
            (Number(dial.dataset.angle || 0) + 30) % 360,
          );
          dial.style.setProperty("--angle", dial.dataset.angle + "deg");
        }
        tuneReceiver();
      };
      return;
    }
    if (input?.type !== "range") return;
    const label = dial.getAttribute("aria-label");
    const update = (value) => {
      input.value = String(value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      el("dialValue").textContent = label + " · " + input.value;
      el("dialValue").showPopover();
      clearTimeout(wireDial.timer);
      wireDial.timer = setTimeout(() => el("dialValue").hidePopover(), 850);
    };
    dial.onwheel = (e) => {
      e.preventDefault();
      update(Number(input.value) + (e.deltaY < 0 ? 3 : -3));
    };
    let origin, start, dragged;
    dial.onpointerdown = (e) => {
      origin = e.clientY;
      start = Number(input.value);
      dragged = false;
      dial.setPointerCapture(e.pointerId);
    };
    dial.onpointermove = (e) => {
      if (!dial.hasPointerCapture(e.pointerId)) return;
      const delta = origin - e.clientY;
      if (Math.abs(delta) > 2) dragged = true;
      if (dragged) update(start + delta);
    };

    dial.onclick = (e) => {
      if (dial.dataset.pullPower && (!dragged || !e.detail)) switchReceiver();
      else if (!dragged || !e.detail)
        update(
          Number(input.value) >= Number(input.max)
            ? Number(input.min)
            : Number(input.value) + 5,
        );
      dragged = false;
    };
    dial.onkeydown = (e) => {
      if (["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"].includes(e.key)) {
        e.preventDefault();
        update(
          Number(input.value) +
            (["ArrowUp", "ArrowRight"].includes(e.key) ? 1 : -1),
        );
      }
    };
  }

  let displayBounds;
  const stage = el("stage");
  let sceneRequest = 0;
  let committedMap;

  // Project the live display into the photographed CRT plane. The same mapping
  // is recalculated after room/receiver zoom and window resizing.
  function projectGlass(mode) {
    if (mode === "screen" || !tube.dataset.quad) {
      tube.style.transform = "none";
      return;
    }
    const width = tube.clientWidth;
    const height = tube.clientHeight;
    if (!width || !height) return;
    const corners = JSON.parse(tube.dataset.quad).map(([x, y]) => [
      x * width,
      y * height,
    ]);
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners;
    // Map the rectangular emulator image onto the photographed glass plane.
    // The cabinet and its controls keep their original photographic perspective.
    const dx1 = x1 - x2,
      dx2 = x3 - x2,
      dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2,
      dy2 = y3 - y2,
      dy3 = y0 - y1 + y2 - y3;
    const determinant = dx1 * dy2 - dx2 * dy1;
    const g = (dx3 * dy2 - dx2 * dy3) / determinant;
    const h = (dx1 * dy3 - dx3 * dy1) / determinant;
    const a = x1 - x0 + g * x1,
      b = x3 - x0 + h * x3;
    const d = y1 - y0 + g * y1,
      e = y3 - y0 + h * y3;
    const matrix = [
      a / width,
      d / width,
      0,
      g / width,
      b / height,
      e / height,
      0,
      h / height,
      0,
      0,
      1,
      0,
      x0,
      y0,
      0,
      1,
    ];
    tube.style.transform = `matrix3d(${matrix.join(",")})`;
  }

  function layoutView() {
    if (!displayBounds) return;
    const mode = el("view").value;
    document.querySelector("main").dataset.view = mode;
    const [x, y, w, h] = displayBounds;
    const aspect = Number(stage.style.getPropertyValue("--ratio"));
    const available = Math.max(80, innerHeight - 4);
    if (mode === "receiver") {
      const width = Math.min(
        (innerWidth * 330) / w,
        (available * aspect * 305) / h,
      );
      Object.assign(stage.style, {
        width: width + "px",
        left: innerWidth / 2 - (width * (x + w / 2)) / 330 + "px",
        top: available / 2 - ((width / aspect) * (y + h / 2)) / 305 + "px",
        transform: "none",
      });
    } else {
      for (const prop of ["width", "left", "top", "transform"])
        stage.style.removeProperty(prop);
    }
    projectGlass(mode);
    const drawer = el("drawer");
    drawer.hidden = mode === "room";
    if (drawer.hidden) drawer.setAttribute("aria-expanded", "false");
    const floating = drawer.getAttribute("aria-expanded") === "true";
    el("keyWindow").hidden = !floating;
    const parent = floating ? el("keyScene") : stage;
    if (consoleKeys.parentNode !== parent)
      parent.append(el("keyboard"), consoleKeys);
    if (floating) clampKeyboard();
    alignPanel();
  }

  function clampKeyboard(x, y) {
    const win = el("keyWindow"),
      box = win.getBoundingClientRect();
    win.style.left =
      Math.max(0, Math.min(x ?? box.left, innerWidth - box.width)) + "px";
    win.style.top =
      Math.max(0, Math.min(y ?? box.top, innerHeight - box.height)) + "px";
  }
  let grab;
  el("grip").onpointerdown = (e) => {
    if (e.target !== el("grip")) return;
    const box = el("keyWindow").getBoundingClientRect();
    grab = [e.clientX - box.left, e.clientY - box.top];
    e.target.setPointerCapture(e.pointerId);
  };
  el("grip").onpointermove = (e) => {
    if (grab) clampKeyboard(e.clientX - grab[0], e.clientY - grab[1]);
  };
  el("grip").onlostpointercapture = () => {
    if (grab) {
      document.dispatchEvent(new Event("keyboardlayout"));
      canvas.focus({ preventScroll: true });
    }
    grab = null;
  };
  el("hideKeys").onclick = () => el("drawer").click();
  el("view").onchange = layoutView;
  const menu = el("displayMenu");

  function closeMenu() {
    el("settingsFlyout").hidden = true;
    el("viewSettings").setAttribute("aria-expanded", "false");
    menu.hidden = true;
  }

  function openMenu(x, y) {
    menu.hidden = false;
    const rect = tube.getBoundingClientRect();
    const left = Math.max(
      0,
      Math.min(
        x ?? rect.right - menu.offsetWidth,
        innerWidth - menu.offsetWidth,
      ),
    );
    const top = Math.max(
      0,
      Math.min(
        y ?? rect.bottom - menu.offsetHeight,
        innerHeight - menu.offsetHeight,
      ),
    );
    Object.assign(menu.style, { left: left + "px", top: top + "px" });
    for (const item of menu.querySelectorAll("[data-view]"))
      item.setAttribute(
        "aria-pressed",
        String(item.dataset.view === el("view").value),
      );
    menu.querySelector('[aria-pressed="true"]').focus();
  }

  function alignPanel() {
    const glass = tube.getBoundingClientRect();

    // Scale the OSD with the receiver so controls fit inside its glass.
    const scale = Math.min(1, glass.width / 345, glass.height / 240);
    Object.assign(panel.style, {
      left: glass.left + glass.width / 2 + "px",
      top: glass.top + glass.height / 2 + "px",
      width: (glass.width / scale) * 0.93 + "px",
      maxHeight: (glass.height / scale) * 0.89 + "px",
      transform: "translate(-50%,-50%) scale(" + scale + ")",
    });
  }

  function settingsSection(name) {
    el("sectionTitle").textContent = name;
    for (const section of panel.querySelectorAll("[data-settings]"))
      section.hidden = section.dataset.settings !== name;
  }

  function openSettings(section = "Machine") {
    settingsSection(section);
    closeMenu();
    alignPanel();
    panel.showModal();
  }
  for (const item of menu.querySelectorAll("[data-view]"))
    item.onclick = () => {
      el("view").value = item.dataset.view;
      closeMenu();
      el("view").dispatchEvent(new Event("change", { bubbles: true }));
      canvas.focus();
    };
  tube.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    openMenu(e.clientX, e.clientY);
  });

  canvas.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openMenu();
      }
    },
    true,
  );

  document.addEventListener("pointerdown", (e) => {
    if (!menu.contains(e.target)) closeMenu();
  });
  menu.onkeydown = (e) => {
    if (e.key === "Escape") {
      closeMenu();
      canvas.focus();
    }
  };

  const flyout = el("settingsFlyout");
  for (const section of panel.querySelectorAll("[data-settings]")) {
    const choice = document.createElement("button");
    choice.textContent = section.dataset.settings;
    choice.onclick = () => openSettings(section.dataset.settings);
    flyout.append(choice);
  }
  function showSections() {
    flyout.hidden = false;
    el("viewSettings").setAttribute("aria-expanded", "true");
    const anchor = el("viewSettings").getBoundingClientRect();
    const width = flyout.offsetWidth,
      height = flyout.offsetHeight;
    const right = anchor.right + 3;
    const left = right + width <= innerWidth ? right : anchor.left - width - 3;
    flyout.style.left = Math.max(0, left) + "px";
    flyout.style.top =
      Math.max(0, Math.min(anchor.top, innerHeight - height)) + "px";
    if (document.activeElement === el("viewSettings"))
      flyout.firstElementChild.focus();
  }
  el("settingsBack").onclick = () => {
    panel.close();
    openMenu();
    showSections();
  };
  el("viewSettings").addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") showSections();
  });
  el("viewSettings").onclick = showSections;
  el("viewSettings").onkeydown = (event) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      showSections();
    }
  };
  flyout.onkeydown = (event) => {
    if (event.key === "ArrowLeft" || event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      flyout.hidden = true;
      el("viewSettings").setAttribute("aria-expanded", "false");
      el("viewSettings").focus();
    } else if (["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      const choices = [...flyout.children];
      const offset = event.key === "ArrowUp" ? -1 : 1;
      choices[
        (choices.indexOf(document.activeElement) + choices.length + offset) %
          choices.length
      ].focus();
    }
  };
  el("drawer").onclick = () => {
    closeMenu();
    const k = el("drawer");
    k.setAttribute(
      "aria-expanded",
      String(k.getAttribute("aria-expanded") !== "true"),
    );
    layoutView();
    document.dispatchEvent(new Event("keyboardlayout"));
    canvas.focus({ preventScroll: true });
  };
  window.addEventListener("resize", layoutView);

  // Position and extent of the actual luminous lens, in scene coordinates.
  const lamps = {};

  function syncStandby() {
    const off = tube.classList.contains("standby");
    const lamp = el("standbyLamp");
    lamp.hidden = !off || !lamps[stage.dataset.scene];
    for (const button of el("dials").querySelectorAll(
      "[data-control=standby], [data-pull-power]",
    ))
      button.setAttribute("aria-pressed", String(off));
    document.dispatchEvent(
      new CustomEvent("receiversignal", {
        detail: !off && selectedInput === connectedInput,
      }),
    );
  }

  function switchReceiver() {
    tube.classList.toggle("standby");
    syncStandby();
  }
  async function receiver(style, scenes) {
    const model = el("machine").value,
      standard = el("video").value;
    const id = [
      { xe: "130xe", xl: "800xl", 800: "800", 5200: "5200" }[model],
      standard,
      style,
    ].join("-");
    const request = ++sceneRequest;
    const map = scenes.resolve(id, customRoom());
    if (!map) throw new Error("Photographic scene unavailable: " + id);
    const prepared = await prepareScene(map);
    if (request !== sceneRequest) return;
    mountScene(map, prepared, place);
    committedMap = map;
    stage.dataset.scene = id;
    const glass = map.glass;
    const ratio = map.canvas[0] / map.canvas[1];
    stage.style.setProperty("--ratio", ratio);
    // Receiver zoom includes the actual cabinet and all of its controls.
    const [x, y, width, height] = map.hardware.display.bounds;
    displayBounds = [x - 4, y - 4, width + 8, height + 8];
    place(tube, glass);
    tube.dataset.quad = JSON.stringify(map.glassQuad);
    place(el("keyboard"), [0, 0, 330, 305]);
    place(consoleKeys, [0, 0, 330, 305]);
    place(el("dials"), [0, 0, 330, 305]);
    el("about").hidden = !map.badge;
    if (map.badge) place(el("about"), map.badge);
    for (const name of ["drive", "drivePower", "drivePowerLamp", "robotLamp"])
      el(name).hidden = !map.driveOutline;
    if (map.driveOutline) {
      place(el("robotLamp"), map.driveLamp);
      placeOutline(el("drive"), map.driveOutline);
      placeOutline(drivePower, map.drivePower);
      place(el("drivePowerLamp"), map.drivePowerLamp);
    }
    el("consolePower").hidden = !map.consolePower;
    el("cartridgeSlot").hidden = !map.cartridgeSlot;
    if (map.consolePower) {
      placeOutline(el("consolePower"), map.consolePower);
      placeOutline(el("cartridgeSlot"), map.cartridgeSlot);
    }
    connectedInput = selectedInput = map.signalInput;
    tube.classList.remove("signal-off");
    if (
      !map.pullPower &&
      !map.dials.some(([control]) => control === "standby")
    ) {
      tube.classList.remove("standby");
    }
    mapPhotoKeys(map.keys, map.bindings);
    el("grip").firstChild.textContent =
      map.keyRole === "controller" ? "5200 controller" : "Atari keyboard";
    el("keyWindow").style.width =
      map.keyRole === "controller" ? "min(340px, 90vw, 65dvh)" : "";
    el("drawer").textContent =
      map.keyRole === "controller" ? "Controller" : "Keyboard";
    el("keyboard").setAttribute(
      "aria-label",
      map.keyRole === "controller" ? "5200 controller" : "Atari keyboard",
    );
    el("keyWindow").setAttribute(
      "aria-label",
      map.keyRole === "controller"
        ? "Photographed 5200 controller"
        : "Photographed Atari keyboard",
    );
    const crop = el("keyCrop"),
      detail = el("keyScene");
    // Use the traced caps as the source of truth, including extra photographed switches.
    const points =
      map.keyRole === "controller"
        ? (() => {
            const input = map.hardware.controller;
            const [x, y, w, h] = input.bounds;
            const [u, v, cw, ch] = input.inputCrop || [0, 0, 1, 1];
            return [
              [x + u * w, y + v * h],
              [x + (u + cw) * w, y + (v + ch) * h],
            ];
          })()
        : map.keys.flatMap(([, outline]) => outline);
    const xs = points.map(([x]) => x),
      ys = points.map(([, y]) => y);
    const cx = Math.min(...xs) - 5,
      cy = Math.min(...ys) - 4;
    const cw = Math.max(...xs) - cx + 5,
      ch = Math.max(...ys) - cy + 4;
    crop.style.aspectRatio = String((ratio * (cw / 330)) / (ch / 305));
    Object.assign(detail.style, {
      width: (330 / cw) * 100 + "%",
      height: (305 / ch) * 100 + "%",
      left: (-cx / cw) * 100 + "%",
      top: (-cy / ch) * 100 + "%",
    });
    el("dials").replaceChildren(
      ...map.dials.map(([target, points, options = {}]) => {
        const dial = document.createElement("button");
        dial.className = "spot dial";
        const label = {
          tune: "Tune television",
          standby: "Display standby",
          hhold: "Horizontal hold",
          vhold: "Vertical hold",
          tint: "Tint",
          volume: "Volume",
          brightness: "Brightness",
          contrast: "Contrast",
          colour: "Colour",
        }[target];
        if (map.pullPower && target === "volume") {
          dial.dataset.pullPower = "true";
          dial.setAttribute(
            "aria-label",
            "Power (press) and volume (drag or scroll)",
          );
        } else {
          dial.setAttribute(
            "aria-label",
            options.label || label || "Display calibration settings",
          );
        }
        placeOutline(dial, points);
        dial.style.borderRadius = "0";
        dial.onclick = () => {
          if (target === "standby") switchReceiver();
          else {
            openSettings(target === "volume" ? "Sound" : "Display");
            if (target !== "settings") el(target)?.focus();
          }
        };
        dial.dataset.control = target;
        dial.dataset.motion =
          options.motion || (target === "standby" ? "rock" : "turn");
        if (options.latch) {
          dial.dataset.latch = "true";
          dial.setAttribute("aria-pressed", "true");
        }
        if (target.startsWith("input-")) {
          dial.setAttribute("aria-pressed", String(target === selectedInput));
        }
        dial.addEventListener("pointerdown", () => {
          dial.classList.add("touching");
          clearTimeout(dial.touchTimer);
          dial.touchTimer = setTimeout(
            () => dial.classList.remove("touching"),
            160,
          );
        });
        wireDial(dial, target);
        return dial;
      }),
    );
    syncStandby();
    prepareFeedback();
    for (const dial of el("dials").children) {
      const input = el(dial.dataset.control);
      if (input?.type === "range") knobAngle(input);
    }
    layoutView();
    document.dispatchEvent(new CustomEvent("scenechange", { detail: map }));
  }
  for (const name of ["brightness", "contrast", "colour", "tint"])
    el(name).oninput = () =>
      (canvas.style.filter =
        "brightness(" +
        el("brightness").value +
        "%) contrast(" +
        el("contrast").value +
        "%) saturate(" +
        el("colour").value +
        "%) hue-rotate(" +
        el("tint").value +
        "deg)");

  for (const id of ["hhold", "vhold"])
    el(id).oninput = () => {
      canvas.style.transform =
        "translate(" + el("hhold").value + "%," + el("vhold").value + "%)";
    };

  function displayStyle(scenes) {
    const scan = el("scan").checked;
    tube.classList.toggle("scan", scan);
    return receiver(scan ? "tv" : "monitor", scenes);
  }

  // During a drag, transform the existing input groups with their photograph.
  // Commit through the normal resolver on release; do not regenerate dozens of
  // key cutouts on each pointer event.
  displayStyle.preview = (map) => {
    if (!committedMap || committedMap.id !== map.id) return;
    previewPlacements(map, place);
    const moveGroup = (node, role) => {
      const before = committedMap.hardware[role].bounds;
      const after = map.hardware[role].bounds;
      const sx = after[2] / before[2],
        sy = after[3] / before[3];
      place(node, [
        after[0] - sx * before[0],
        after[1] - sy * before[1],
        330 * sx,
        305 * sy,
      ]);
    };
    moveGroup(el("keyboard"), map.keyRole);
    moveGroup(consoleKeys, map.keyRole);
    moveGroup(el("dials"), "display");
    place(tube, map.glass);
    tube.dataset.quad = JSON.stringify(map.glassQuad);
    if (map.badge) place(el("about"), map.badge);
    if (map.driveOutline) {
      placeOutline(el("drive"), map.driveOutline);
      placeOutline(drivePower, map.drivePower);
      place(el("robotLamp"), map.driveLamp);
      place(el("drivePowerLamp"), map.drivePowerLamp);
    }
    if (map.consolePower) {
      placeOutline(el("consolePower"), map.consolePower);
      placeOutline(el("cartridgeSlot"), map.cartridgeSlot);
    }
    projectGlass("room");
  };

  return displayStyle;
}

import { el, tube, canvas, panel, consoleKeys } from "./elements.mjs";
import { place, placeOutline, sceneMaps } from "./scene-geometry.mjs";
import { prepareFeedback, knobAngle } from "./photo-feedback.mjs";

// Bind the photographed hardware once. Changing machine swaps the image and its interaction map together.

// Measure every scene in units of one photograph width. Uniform scaling keeps
// key and dial hit targets registered to the hardware in each photograph.
function measureScene(id, [glass, keyboard, switches, badge, drive, dials], mode) {
  const aspect = id === "130xe-pal-tv" ? 1.5 :
    id === "800-ntsc-monitor" ? 434 / 286 : 1672 / 941;
  const [, , w, h] = glass;
  const picture = Math.min(w / 330, h / (305 * aspect) * 336 / 240);
  const boxes = [glass, ...dials.map(([dx, dy]) => [dx - 6, dy - 6, 12, 12])];
  if (mode === "room") boxes.push(keyboard, switches, badge, drive);
  const left = Math.max(0, Math.min(...boxes.map(b => b[0])) - 12);
  const top = Math.max(0, Math.min(...boxes.map(b => b[1])) - 16);
  const right = Math.min(330, Math.max(...boxes.map(b => b[0] + b[2])) + 12);
  const bottom = Math.min(305, Math.max(...boxes.map(b => b[1] + b[3])) + 16);
  return { aspect, picture, left, top, right, bottom };
}

export function createReceiver(mapPhotoKeys) {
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
      if (!dragged || !e.detail)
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

  const layouts = Object.fromEntries(["room", "receiver"].map(mode => [mode,
    Object.fromEntries(Object.entries(sceneMaps).map(([id, map]) => [id, measureScene(id, map, mode)])),
  ]));
  const stage = el("stage");
  el("scene").addEventListener("load", prepareFeedback);

  function layoutView() {
    if (!stage.dataset.scene) return;
    const mode = el("view").value;
    document.querySelector("main").dataset.view = mode;
    if (layouts[mode]) {
      const scenes = layouts[mode];
      // Use the largest common picture that leaves every scene's controls visible.
      const pictureWidth = Math.min(...Object.values(scenes).map(scene =>
        scene.picture * Math.min(innerWidth * 330 / (scene.right - scene.left),
          innerHeight * 305 * scene.aspect / (scene.bottom - scene.top))));
      const scene = scenes[stage.dataset.scene];
      const width = pictureWidth / scene.picture;
      Object.assign(stage.style, {
        width: width + "px",
        left: (innerWidth - width * (scene.left + scene.right) / 330) / 2 + "px",
        top: (innerHeight - width * (scene.top + scene.bottom) / (305 * scene.aspect)) / 2 + "px",
        transform: "none",
      });
    } else {
      for (const prop of ["width", "left", "top", "transform"])
        stage.style.removeProperty(prop);
    }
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
    const width = flyout.offsetWidth, height = flyout.offsetHeight;
    const right = anchor.right + 3;
    const left = right + width <= innerWidth ? right : anchor.left - width - 3;
    flyout.style.left = Math.max(0, left) + "px";
    flyout.style.top = Math.max(0, Math.min(anchor.top, innerHeight - height)) + "px";
    if (document.activeElement === el("viewSettings")) flyout.firstElementChild.focus();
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
      choices[(choices.indexOf(document.activeElement) + choices.length + offset) % choices.length].focus();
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
  const lamps = {
    "130xe-ntsc-monitor": [210.25, 156.6, 3.1, 4.1],
    "130xe-pal-monitor": [204.5, 163.4, 2.8, 4],
    "130xe-pal-tv": [237.3, 152.4, 2.7, 3.3],
    "800-pal-monitor": [203.8, 147.8, 2.8, 4],
    "800-pal-tv": [224.4, 148.4, 2, 3],
    "800xl-ntsc-tv": [223.5, 159.8, 3, 3.8],
    "800xl-pal-monitor": [225.8, 145.7, 2.8, 4],
    "800xl-pal-tv": [216.7, 136.6, 2.9, 4.3],
  };

  function syncStandby() {
    const off = tube.classList.contains("standby");
    const lamp = el("standbyLamp");
    lamp.hidden = !off || !lamps[stage.dataset.scene];
    for (const button of el("dials").querySelectorAll("[data-control=standby]"))
      button.setAttribute("aria-pressed", String(off));
  }

  function switchReceiver() {
    tube.classList.toggle("standby");
    syncStandby();
  }
  function receiver(style, controls) {
    const model = el("machine").value,
      standard = el("video").value;
    const id = [
      { xe: "130xe", xl: "800xl", 800: "800" }[model],
      standard,
      style,
    ].join("-");
    const [glass, keyboard, switches, badge, drive, dials] = sceneMaps[id];
    const stage = el("stage"),
      photo = el("scene");
    stage.dataset.scene = id;
    if (lamps[id]) place(el("standbyLamp"), lamps[id]);
    photo.src = "backgrounds/" + id + ".webp";
    photo.alt =
      el("machine").selectedOptions[0].textContent +
      " · " +
      standard.toUpperCase() +
      " " +
      style;
    const ratio = layouts.room[id].aspect;
    stage.style.setProperty("--ratio", ratio);
    place(tube, glass);
    place(el("keyboard"), keyboard);
    place(consoleKeys, switches);
    place(el("about"), badge);
    place(el("drive"), drive);
    place(el("robotLamp"), controls[id].driveLamp);

    consoleKeys.style.setProperty("--switch-image", 'url("' + photo.src + '")');
    consoleKeys.style.setProperty(
      "--switch-size",
      (330 / switches[2]) * 100 + "% " + (305 / switches[3]) * 100 + "%",
    );
    consoleKeys.style.setProperty(
      "--switch-position",
      (switches[0] / (330 - switches[2])) * 100 +
        "% " +
        (switches[1] / (305 - switches[3])) * 100 +
        "%",
    );
    const map = controls[id];
    if (!map.dials.some(([control]) => control === "standby")) {
      tube.classList.remove("standby");
    }
    mapPhotoKeys(map.keys);
    const crop = el("keyCrop"),
      detail = el("keyScene");
    // Use the traced caps as the source of truth, including extra photographed switches.
    const points = map.keys.flatMap(([, outline]) => outline);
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
    el("keyPhoto").src = photo.getAttribute("src");
    el("dials").replaceChildren(
      ...map.dials.map(([target, points]) => {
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
        dial.setAttribute("aria-label", label);
        placeOutline(dial, points);
        dial.style.borderRadius = "0";
        dial.onclick = () => {
          if (target === "standby") switchReceiver();
          else {
            openSettings(target === "volume" ? "Sound" : "Display");
            el(target).focus();
          }
        };
        dial.dataset.control = target;
        dial.dataset.motion =
          target === "standby"
            ? "rock"
            : id === "800xl-pal-tv"
              ? "slide"
              : id === "800-pal-tv" && target === "tune" && points[0][1] < 85
                ? "push"
                : "turn";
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

  function displayStyle(controls) {
    const scan = el("scan").checked;
    tube.classList.toggle("scan", scan);
    receiver(scan ? "tv" : "monitor", controls);
  }

  return displayStyle;
}

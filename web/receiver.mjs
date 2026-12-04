import { sceneGeometry, renderScene, bounds } from "./hardware-scene.mjs";
import { homography, cssMatrix } from "./hardware-geometry.mjs";
import { el, tube, canvas, panel, consoleKeys } from "./elements.mjs";
import { place, placeOutline } from "./scene-geometry.mjs";
import { prepareFeedback, knobAngle } from "./photo-feedback.mjs";

// Bind the photographed hardware once. Changing machine swaps the image and its interaction map together.

export function createReceiver(mapPhotoKeys, setJoystick) {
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
  el("scene").addEventListener("load", prepareFeedback);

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
    const drawer = el("drawer");
    drawer.hidden = mode === "room";
    if (drawer.hidden) drawer.setAttribute("aria-expanded", "false");
    const floating = drawer.getAttribute("aria-expanded") === "true";
    el("keyWindow").hidden = !floating;
    const parent = floating ? el("keyScene") : stage;
    if (consoleKeys.parentNode !== parent)
      parent.append(el("keyboard"), consoleKeys);
    if (floating) clampKeyboard();
    if (currentMap && mode !== "screen") {
      const [gx, gy, gw, gh] = bounds(currentMap.glass);
      const box = stage.getBoundingClientRect();
      const width = (gw / 330) * box.width,
        height = (gh / 305) * box.height;
      const target = currentMap.glass.map(([x, y]) => [
        ((x - gx) / 330) * box.width,
        ((y - gy) / 305) * box.height,
      ]);
      tube.style.transform = cssMatrix(
        homography(
          [
            [0, 0],
            [width, 0],
            [width, height],
            [0, height],
          ],
          target,
        ),
      );
    }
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

  let currentMap,
    generation = 0,
    driveEnabled = true;
  document.addEventListener("emulatorboot", () => {
    driveEnabled = true;
    for (const dial of el("dials").querySelectorAll(
      '[data-control="drivePower"]',
    ))
      dial.setAttribute("aria-pressed", "true");
  });
  function syncStandby() {
    const off = tube.classList.contains("standby");
    const lamp = el("standbyLamp");
    lamp.hidden = !off || !currentMap?.lamps.length;
    for (const button of el("dials").querySelectorAll(
      "[data-control=standby], [data-pull-power]",
    ))
      button.setAttribute("aria-pressed", String(off));
  }

  function switchReceiver() {
    tube.classList.toggle("standby");
    syncStandby();
  }
  async function receiver(style, hardware) {
    const id = [
      { xe: "130xe", xl: "800xl", 800: "800" }[el("machine").value],
      el("video").value,
      style,
    ].join("-");
    const request = ++generation;
    stage.dataset.loading = "true";
    try {
      const map = sceneGeometry(hardware.inventory, hardware.atlas, id);
      const url = await renderScene(hardware.inventory, id);
      if (request !== generation) return;
      const photo = el("scene");
      photo.src = url;
      await photo.decode();
      if (request !== generation) return;
      currentMap = map;
      tube.classList.remove("no-signal");
      canvas.style.scale = "1";
      stage.dataset.scene = id;
      stage.dataset.loading = "false";
      photo.alt = id.replaceAll("-", " ") + " · real hardware photographs";
      const ratio = map.size[0] / map.size[1];
      stage.style.setProperty("--ratio", ratio);
      displayBounds = map.receiver;
      place(tube, bounds(map.glass));
      tube.dataset.glass = JSON.stringify(map.glass);
      if (map.badge) placeOutline(el("about"), map.badge);
      if (map.drive) placeOutline(el("drive"), map.drive);
      if (map.driveLamp) placeOutline(el("robotLamp"), map.driveLamp);
      if (map.lamps.length)
        placeOutline(el("standbyLamp"), map.lamps[0].outline);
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
        ...map.dials.map((control) => {
          const dial = document.createElement("button");
          dial.className = "spot dial";
          dial.setAttribute("aria-label", control.label);
          placeOutline(dial, control.outline);
          dial.dataset.control = control.action;
          dial.dataset.sourceControl = control.id;
          dial.dataset.motion = control.motion || "push";
          if (control.pullPower) dial.dataset.pullPower = "true";
          dial.addEventListener("pointerdown", () => {
            dial.classList.add("touching");
            clearTimeout(dial.touchTimer);
            dial.touchTimer = setTimeout(
              () => dial.classList.remove("touching"),
              160,
            );
          });
          if (control.action === "standby") dial.onclick = switchReceiver;
          else if (control.action === "mute")
            dial.onclick = () => {
              const volume = el("volume");
              const previous = Number(volume.dataset.unmuted || 70);
              volume.dataset.unmuted = volume.value;
              volume.value = Number(volume.value) ? "0" : String(previous);
              volume.dispatchEvent(new Event("input", { bubbles: true }));
            };
          else if (control.action === "drivePower") {
            dial.dataset.motion = "rock";
            dial.setAttribute("aria-pressed", String(driveEnabled));
            dial.onclick = () => {
              driveEnabled = !driveEnabled;
              dial.setAttribute("aria-pressed", String(driveEnabled));
              document.dispatchEvent(
                new CustomEvent("drivepower", { detail: driveEnabled }),
              );
            };
          } else if (["fire", "joystick"].includes(control.action)) {
            let held = false;
            let origin;
            if (control.action === "joystick") dial.dataset.motion = "none";
            const move = (event) => {
              if (!held) return;
              const x = event.clientX - origin[0],
                y = event.clientY - origin[1];
              setJoystick(
                control.action === "joystick"
                  ? (x < -8 ? 4 : x > 8 ? 8 : 0) | (y < -8 ? 1 : y > 8 ? 2 : 0)
                  : null,
                control.action === "fire" ? true : null,
              );
            };
            dial.onpointerdown = (event) => {
              event.preventDefault();
              held = true;
              origin = [event.clientX, event.clientY];
              dial.setPointerCapture(event.pointerId);
              move(event);
            };
            dial.onpointermove = move;
            dial.onlostpointercapture = () => {
              held = false;
              setJoystick(
                control.action === "joystick" ? 0 : null,
                control.action === "fire" ? false : null,
              );
              canvas.focus();
            };
          } else if (control.action === "input")
            dial.onclick = () => {
              for (const other of el("dials").querySelectorAll(
                "[data-control=input]",
              ))
                other.setAttribute("aria-pressed", String(other === dial));
              tube.classList.toggle("no-signal", control.input !== "LINE A");
            };
          else if (control.action === "secam")
            dial.onclick = () => {
              dial.setAttribute(
                "aria-pressed",
                String(dial.getAttribute("aria-pressed") !== "true"),
              );
            };
          else if (control.action === "scan-size")
            dial.onclick = () => {
              const active = dial.getAttribute("aria-pressed") !== "true";
              dial.setAttribute("aria-pressed", String(active));
              canvas.style.scale = active ? ".91" : "1";
            };
          else if (control.action === "sync-source" || control.action === "afc")
            dial.onclick = () => {
              const active = dial.getAttribute("aria-pressed") !== "true";
              dial.setAttribute("aria-pressed", String(active));
              if (control.action === "sync-source")
                tube.classList.toggle("no-signal", active);
            };
          else {
            wireDial(dial, control.action);
            if (control.delta)
              dial.onclick = () => {
                const input = el(control.action);
                input.value = String(Number(input.value) + control.delta);
                input.dispatchEvent(new Event("input", { bubbles: true }));
              };
          }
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
    } catch (error) {
      if (request !== generation) return;
      stage.dataset.loading = "false";
      el("notice").textContent = error.message;
      el("notice").hidden = false;
      throw error;
    }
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
    return receiver(scan ? "tv" : "monitor", controls);
  }

  return displayStyle;
}

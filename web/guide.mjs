import { guides } from "./guide-lines.mjs";
import { canvas, el } from "./elements.mjs";

// Cabinet edge and callout height, measured in a 400 × 225 room.
const cabinet = {
  "800-pal-tv": [125, 24], "800-pal-monitor": [120, 24],
  "800-ntsc-tv": [290, 18], "800-ntsc-monitor": [110, 20],
  "800xl-pal-tv": [290, 32], "800xl-pal-monitor": [115, 22],
  "800xl-ntsc-tv": [115, 20], "800xl-ntsc-monitor": [115, 22],
  "130xe-pal-tv": [95, 22], "130xe-pal-monitor": [117, 22],
  "130xe-ntsc-tv": [108, 22], "130xe-ntsc-monitor": [279, 26],
};

const topics = [
  ["#quickSwitch", "Change machines", "Pick an Atari, emulator or zoom here. PAL takes you to Britain and NTSC to America. Turn scanlines off to swap the TV for a monitor."],
  ["#tube", "Find the settings", "Right-click the picture and open Settings for memory, sound and display options. Altirra has an extra page of its own."],
  ["#dials [data-control=volume]", "Turn it up", "Try dragging this control or rolling the mouse wheel over it to change the volume."],
  ["#stickPhoto", "Set up a joystick", "Click the joystick to assign keys or a gamepad to either player."],
  ["#drive", "Load a game", "Click the drive slot to open an ATR disk or XEX program. You can also drop a file onto the setup."],
  ["#keyboard button", "Try the keys", "Click the photographed keys or type on your keyboard. When zoomed in, right-click the screen and choose Keyboard."],
  ["#portrait", "Change the picture", "Click the frame to cycle through famous faces and bands. Each computer and region remembers your pick."],
];

export function createGuide() {
  // The v1 flag had no character identity. Give each guide a fresh introduction.
  const prefix = "atari800.guide.v2:" + new URL(".", location.href).pathname + ":";
  const dismissed = new Set();
  try {
    for (const id of Object.keys(guides)) {
      if (localStorage.getItem(prefix + id) === "dismissed") dismissed.add(id);
    }
  } catch { /* Keep dismissals in memory when storage is unavailable. */ }
  const host = document.createElement("aside");
  host.id = "comicGuide";
  host.hidden = true;
  host.innerHTML = `
    <button id="helpTab" aria-label="Show me around"><span></span></button>
    <button id="hideHint" aria-label="Dismiss invitation">×</button>
    <section id="tour" hidden aria-label="Guided tour">
      <button id="exitTour" aria-label="Close tour">×</button>
      <div aria-live="polite"><small></small><h2></h2><p></p></div>
      <footer><button id="prevTip">Back</button><button id="nextTip">Next</button></footer>
    </section>`;
  const badge = document.createElement("div");
  badge.id = "guideBadge";
  const img = new Image();
  img.alt = "";
  img.onload = () => {
    if (img.naturalWidth) host.classList.remove("loadingFace");
  };
  badge.append(img);
  host.prepend(badge);
  document.querySelector("main").append(host);
  const tab = el("helpTab"), tour = el("tour");
  let game = false, current = -1, target, previousView;

  function finish() {
    const id = badge.dataset.guide;
    dismissed.add(id);
    try { localStorage.setItem(prefix + id, "dismissed"); } catch {}
    target?.classList.remove("tourTarget");
    current = -1;
    if (previousView) {
      el("view").value = previousView;
      previousView = null;
      el("view").dispatchEvent(new Event("change", { bubbles: true }));
    }
    layout();
    canvas.focus({ preventScroll: true });
  }

  function layout() {
    const model = el("machine").value;
    const screenOnly = el("view").value === "screen";
    const active = current >= 0;
    const scene = el("stage").dataset.scene;
    const id = scene?.split("-").slice(0, 2).join("-");
    const guide = guides[id];
    host.hidden = !guide || (!active && (dismissed.has(id) || game || screenOnly));
    if (host.hidden) return;
    host.dataset.model = model;
    host.dataset.region = el("video").value;
    host.classList.toggle("guiding", active);
    tour.hidden = !active;
    tab.disabled = active;
    el("hideHint").hidden = active;
    const stage = el("stage").getBoundingClientRect();
    const [edgeX, edgeY] = cabinet[scene];
    const edge = stage.left + stage.width * edgeX / 400;
    const place = width => Math.max(30, Math.min(innerWidth - width - 30, edgeX > 200 ? edge + 8 : edge - width - 8));
    const topEdge = Math.max(38, Math.min(innerHeight - badge.offsetHeight - 12, stage.top + stage.height * edgeY / 225));
    host.classList.toggle("rightSide", edgeX > 200);
    if (badge.dataset.guide !== id) {
      badge.dataset.guide = id;
      host.classList.add("loadingFace");
      // Trace each silhouette on a 200-unit square with the source centred.
      const [cx, top, height] = guide.crop;
      const points = guide.outline.split(" ").map(Number);
      const vertices = [];
      for (let i = 0; i < points.length; i += 2) {
        vertices.push(points[i] / 2 + "% " + points[i + 1] / 2 + "%");
      }
      img.style.clipPath = "polygon(" + vertices.join(",") + ")";
      img.style.width = 20000 / height + "%";
      img.style.left = 50 - cx * 100 / height + "%";
      img.style.top = -top * 100 / height + "%";
      img.src = guide.image;
    }
    if (!active) {
      tab.querySelector("span").textContent = guide.invite;
      tab.title = "Show me around";
      tab.setAttribute("aria-label", "Show me around with " + guide.name);
      host.style.left = place(host.offsetWidth) + "px";
      host.style.top = topEdge + "px";
      return;
    }

    tour.querySelector("small").textContent = "Tour  ·  " + (current + 1) + "/" + topics.length;
    tour.querySelector("h2").textContent = guide.lines[current];
    tour.querySelector("p").textContent = topics[current][2];
    tour.setAttribute("aria-label", topics[current][1]);
    const rect = target.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const height = host.offsetHeight + 24;
    const above = active && rect.top >= height &&
      (y > innerHeight / 2 || rect.bottom + height > innerHeight);
    host.classList.toggle("above", above);
    const bound = (n, max) => Math.max(6, Math.min(n, max - 6));
    const left = bound(x - host.offsetWidth / 2, innerWidth - host.offsetWidth);
    const top = bound(above ? rect.top - host.offsetHeight - 18 :
      rect.bottom + (active ? 18 : 3), innerHeight - host.offsetHeight);
    host.style.left = left + "px";
    host.style.top = top + "px";
    host.style.setProperty("--tip", Math.max(16, Math.min(host.offsetWidth - 16, x - left)) + "px");
  }

  function step(direction) {
    target?.classList.remove("tourTarget");
    do {
      current += direction;
      if (!topics[current]) return finish();
      target = document.querySelector(topics[current][0]);
    } while (!target?.offsetWidth);
    target.classList.add("tourTarget");
    el("prevTip").disabled = !current;
    el("nextTip").textContent = current === topics.length - 1 ? "Done" : "Next →";
    layout();
    el("nextTip").focus({ preventScroll: true });
  }

  tab.onclick = start;
  el("nextTip").onclick = () => step(1);
  el("prevTip").onclick = () => step(-1);
  el("hideHint").onclick = el("exitTour").onclick = finish;
  el("quickHelp").onclick = () => {
    el("switchPanel").addEventListener("close", start, { once: true });
    el("switchPanel").close();
  };

  function start() {
    if (img.complete && !img.naturalWidth) delete badge.dataset.guide;
    if (el("view").value !== "room") {
      previousView = el("view").value;
      el("view").value = "room";
      el("view").dispatchEvent(new Event("change", { bubbles: true }));
    }
    step(1);
  }

  document.addEventListener("pointerdown", event => {
    if (current >= 0 && !host.contains(event.target)) finish();
  }, true);
  document.addEventListener("keydown", event => {
    if (!host.hidden && event.key === "Escape" && !document.querySelector("dialog[open], #displayMenu:not([hidden])")) finish();
  });
  window.addEventListener("resize", layout);
  new MutationObserver(layout).observe(el("stage"), { attributes: true, attributeFilter: ["data-scene"] });
  el("view").addEventListener("change", () => requestAnimationFrame(layout));
  return { boot(hasMedia) { game = hasMedia; layout(); } };
}

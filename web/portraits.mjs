import { el, canvas } from "./elements.mjs";

// Frame position and width measured against a 500-unit-wide room.
// The last two values allow for the local lighting and the angle of a shelf.
const mounts = {
  "800-ntsc-monitor": [385, 22, 54, 0.95, 0],
  "800-ntsc-tv": [99, 61, 45, 0.87, 0],
  "800-pal-monitor": [339, 36, 39, 0.91, 0],
  "800-pal-tv": [459, 56, 34, 0.84, 1],
  "800xl-ntsc-monitor": [407, 66, 40, 0.95, -2],
  "800xl-ntsc-tv": [360, 72, 34, 0.85, 4],
  "800xl-pal-monitor": [395, 53, 45, 0.90, 1],
  "800xl-pal-tv": [98, 59, 36, 0.89, 0],
  "130xe-ntsc-monitor": [97, 80, 47, 1.01, 0],
  "130xe-ntsc-tv": [428, 65, 46, 0.91, 4],
  "130xe-pal-monitor": [356, 48, 48, 0.99, 0],
  "130xe-pal-tv": [371, 21, 39, 1.02, 0],
};

const names = {
  carter: "Jimmy Carter",
  reagan: "Ronald Reagan",
  mondale: "Walter Mondale",
  thatcher: "Margaret Thatcher",
  callaghan: "James Callaghan",
  kinnock: "Neil Kinnock",
  martin: "Steve Martin",
  chase: "Chevy Chase",
  murray: "Bill Murray",
  morecambe: "Eric Morecambe",
  atkinson: "Rowan Atkinson",
  mayall: "Rik Mayall",
};

const rooms = {
  "800-ntsc": ["carter", "reagan", "martin"],
  "800xl-ntsc": ["reagan", "mondale", "chase"],
  "130xe-ntsc": ["reagan", "mondale", "murray"],
  "800-pal": ["thatcher", "callaghan", "morecambe"],
  "800xl-pal": ["thatcher", "kinnock", "atkinson"],
  "130xe-pal": ["thatcher", "kinnock", "mayall"],
};

export function createPortrait() {
  const frame = el("portrait");
  const print = frame.querySelector("img");
  const choices = new Map();
  const prefix = "atari800.portrait.v1:" + new URL(".", location.href).pathname + ":";

  return function show(id) {
    const mount = mounts[id];
    frame.hidden = !mount;
    if (!mount) return;
    const [x, y, width, brightness, angle] = mount;
    Object.assign(frame.style, {
      left: x / 5 + "%",
      top: y * 1672 / (5 * 941) + "%",
      width: width / 5 + "%",
      filter: "brightness(" + brightness + ")",
      transform: "rotate(" + angle + "deg)",
    });

    // Keep a room's selection when switching between TV and monitor.
    const [model, region] = id.split("-");
    const room = model + "-" + region;
    const subjects = rooms[room];
    if (!choices.has(room)) {
      let saved;
      try { saved = localStorage.getItem(prefix + room); } catch {}
      choices.set(room, subjects.includes(saved) ? saved : subjects[0]);
    }

    function display() {
      const subject = choices.get(room);
      print.src = "portraits/" + subject + ".webp";
      frame.setAttribute("aria-label", "Change portrait of " + names[subject]);
    }
    frame.onclick = () => {
      const next = (subjects.indexOf(choices.get(room)) + 1) % subjects.length;
      choices.set(room, subjects[next]);
      try { localStorage.setItem(prefix + room, subjects[next]); } catch {}
      display();
      canvas.focus({ preventScroll: true });
    };
    display();
  };
}

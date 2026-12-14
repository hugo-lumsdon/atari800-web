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
  tears: "Tears for Fears",
  jovi: "Bon Jovi",
  duran: "Duran Duran",
  vanhalen: "Van Halen",
  queenband: "Queen",
  kiss: "KISS",
  carter: "Jimmy Carter",
  reagan: "Ronald Reagan",
  jackson: "Jesse Jackson",
  sagan: "Carl Sagan",
  ride: "Sally Ride",
  williams: "Robin Williams",
  parton: "Dolly Parton",
  prince: "Prince",
  queen: "Queen Elizabeth II",
  kate: "Kate Bush",
  freddie: "Freddie Mercury",
  bowie: "David Bowie",
  diana: "Diana, Princess of Wales",
  mercury: "Freddie Mercury",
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
  "800-ntsc": ["carter", "reagan", "martin", "williams", "parton", "sagan", "kiss"],
  "800xl-ntsc": ["reagan", "jackson", "chase", "ride", "sagan", "vanhalen"],
  "130xe-ntsc": ["reagan", "jackson", "murray", "prince", "ride", "jovi"],
  "800-pal": ["thatcher", "callaghan", "morecambe", "queen", "freddie", "kate", "queenband"],
  "800xl-pal": ["thatcher", "kinnock", "atkinson", "bowie", "kate", "queen", "duran"],
  "130xe-pal": ["thatcher", "kinnock", "mayall", "diana", "mercury", "bowie", "tears"],
};

// Enlarge wider publicity and concert shots within the fixed frame.
const framing = {
  jackson: [1.45, "44% 20%"],
  williams: [1.6, "68% 15%"],
  sagan: [1.35, "50% 8%"],
  prince: [1.9, "50% 17%"],
  kate: [1.6, "50% 0%"],
  bowie: [2.15, "55% 6%"],
  diana: [1.35, "50% 0%"],
  mercury: [1.7, "34% 4%"],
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
      const [zoom, focus] = framing[subject] || [1, "center"];
      print.style.setProperty("--zoom", zoom);
      print.style.setProperty("--focus", focus);
      print.classList.toggle("group", ["queenband", "duran", "vanhalen", "jovi"].includes(subject));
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

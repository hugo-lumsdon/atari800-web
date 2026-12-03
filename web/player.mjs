import { el, canvas, panel, consoleKeys } from "./elements.mjs";
import { createKeyboard } from "./keyboard.mjs";
import { createReceiver } from "./receiver.mjs";
import { restorePreferences } from "./preferences.mjs";
import { loadSceneCatalog } from "./photo-scene.mjs";
import { identifyMedia, cartridgeBytes } from "./media.mjs";
import { createRoomEditor } from "./room-editor.mjs";
import createEmulator from "./atari800.mjs";

let currentEmulator;
let driveEnabled = true;
let receiverAudible = true;
let refreshAudioLevel = () => {};
document.addEventListener("receiversignal", (event) => {
  receiverAudible = event.detail;
  refreshAudioLevel();
});
document.addEventListener("drivepower", (event) => {
  driveEnabled = event.detail;
  if (currentEmulator) currentEmulator._drive_power(Number(driveEnabled));
});

const context = canvas.getContext("2d");
const image = context.createImageData(canvas.width, canvas.height);
const button = el("power"),
  file = el("file"),
  status = el("status");
const hardware = ["machine", "memory", "video", "basic", "file"].map(el);
const models = {
  xl: [[64, 0]],
  xe: [
    [128, 1],
    [320, 3],
    [576, 4],
    [1088, 5],
  ],
  800: [[48, 2]],
  5200: [[16, 6]],
};
let playing = false,
  paused = false,
  frameId,
  audio,
  config,
  scenes;
const keyboard = createKeyboard(() => playing && !paused);
el("controllerStart").onclick = () => {
  panel.close();
  keyboard.pressControllerKey(0x39);
};
const room = createRoomEditor({
  refresh: () => scenes && displayStyle(),
  preview: (custom) => {
    const id = el("stage").dataset.scene;
    if (id && scenes) refreshReceiver.preview(scenes.resolve(id, custom));
  },
  notice: (message) => notice(message),
});
const refreshReceiver = createReceiver(
  keyboard.mapPhotoKeys,
  () => room.current,
);
document.addEventListener("layoutedit", keyboard.clearInput);
const displayStyle = () =>
  refreshReceiver(scenes).catch((error) => notice(error.message));
el("video").onchange = () => {
  if (el("machine").value === "5200") el("video").value = "ntsc";
  return displayStyle();
};
el("about").onclick = () => el("credits").showModal();
panel.addEventListener("close", () => {
  if (playing && !paused) canvas.focus();
});
let captureAudio,
  recorder,
  booting = false;
const notice = (message) => {
  el("notice").textContent = message;
  el("notice").hidden = !message;
};
for (const type of ["dragenter", "dragover", "drop"]) {
  window.addEventListener(type, (event) => {
    if (event.dataTransfer.types.includes("Files")) event.preventDefault();
  });
}

function mediaType(bytes, selected) {
  return identifyMedia(
    bytes,
    selected?.name || "",
    selected?.size || bytes.length,
    el("machine").value,
  ).type;
}
const workstation = document.querySelector("main");
workstation.ondragover = (event) => {
  if (event.dataTransfer.types.includes("Files")) event.preventDefault();
};
workstation.ondrop = async (event) => {
  event.preventDefault();
  const files = event.dataTransfer.files;
  if (files.length !== 1)
    return notice("Drop one Atari executable, disk image or cartridge.");
  if (booting) return notice("The computer is starting.");
  const droppedFile = files[0];
  try {
    mediaType(
      new Uint8Array(await droppedFile.slice(0, 16).arrayBuffer()),
      droppedFile,
    );
  } catch (error) {
    return notice(error.message);
  }

  // The browser only exposes the drag data store during the drop dispatch.
  const transfer = new DataTransfer();
  transfer.items.add(droppedFile);
  file.files = transfer.files;
  notice("");
  button.click();
};
// The drive slot boots the selected local file. Cancelling leaves the running
// machine alone, and the settings form can still stage media for a restart.
const drivePicker = document.createElement("input");
drivePicker.type = "file";
drivePicker.accept = file.accept;
el("cartridgeSlot").onclick = () => {
  if (!booting) drivePicker.click();
};
el("drive").onclick = () => {
  if (!booting) drivePicker.click();
};
drivePicker.onchange = async () => {
  const selected = drivePicker.files[0];
  drivePicker.value = "";
  if (!selected) return;
  try {
    mediaType(
      new Uint8Array(await selected.slice(0, 16).arrayBuffer()),
      selected,
    );
    launchMedia(selected);
  } catch (error) {
    notice(error.message);
  }
};

// A user-selected demo stays in this browser. Store small Atari files as
// base64 so the physical drive lamp can restart it on a later visit.
const robotKey = "atari800.robotDemo.v1";
let robotFile;
const chooser = document.createElement("input");
chooser.type = "file";
chooser.accept = file.accept;
function launchMedia(demo) {
  if (booting) return;
  const transfer = new DataTransfer();
  transfer.items.add(demo);
  file.files = transfer.files;
  notice("");
  button.click();
}
chooser.onchange = async () => {
  const selected = chooser.files[0];
  if (!selected) return;
  chooser.value = "";
  try {
    const bytes = new Uint8Array(await selected.arrayBuffer());
    mediaType(bytes);
    robotFile = selected;
    if (bytes.length <= 512 * 1024) {
      let raw = "";
      for (const byte of bytes) raw += String.fromCharCode(byte);
      try {
        localStorage.setItem(robotKey, btoa(raw));
      } catch {}
    }
    launchMedia(selected);
  } catch (error) {
    notice(error.message);
  }
};
el("robotSetup").onclick = () => chooser.click();
el("robotLamp").onclick = () => {
  if (!robotFile) {
    try {
      const saved = localStorage.getItem(robotKey);
      if (saved) {
        const bytes = Uint8Array.from(atob(saved), (c) => c.charCodeAt(0));
        const type = mediaType(bytes);
        robotFile = new File([bytes], type === 1 ? "robot.atr" : "robot.xex");
      }
    } catch {}
  }
  if (robotFile) launchMedia(robotFile);
  else chooser.click();
};

function download(blob, extension) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download =
    "Atari-" +
    el("machine").selectedOptions[0].textContent.split(" ").pop() +
    "-" +
    new Date().toISOString().replace(/[:.]/g, "-") +
    "." +
    extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
el("shot").onclick = () =>
  canvas.toBlob((blob) => {
    if (blob) download(blob, "png");
    else notice("Screenshot unavailable.");
  });
const canRecord =
  typeof MediaRecorder !== "undefined" && !!canvas.captureStream;
el("record").onclick = () => {
  if (recorder) {
    if (recorder.state !== "inactive") recorder.stop();
    return;
  }
  let stream;
  try {
    stream = canvas.captureStream();
    stream.addTrack(captureAudio.stream.getAudioTracks()[0].clone());
    const active = new MediaRecorder(stream);
    const chunks = [];
    active.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    active.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (chunks.length)
        download(
          new Blob(chunks, { type: active.mimeType }),
          active.mimeType.includes("mp4") ? "mp4" : "webm",
        );
      recorder = null;
      el("record").textContent = "Record video";
    };
    active.start();
    recorder = active;
    el("record").textContent = "Stop & save";
    canvas.focus();
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
    notice("Video recording is unavailable in this browser.");
  }
};

function machineConstraints() {
  const consoleMode = el("machine").value === "5200";
  el("video").disabled = consoleMode;
  el("basic").disabled = consoleMode;
  el("inputMode").disabled = consoleMode;
  el("controllerStart").hidden = !consoleMode;
  el("inputHelp").textContent = consoleMode
    ? "5200: Enter/F4 starts; P/F3 pauses; F5 resets. Digits and * / # use the keypad."
    : "PC arrows move the Atari cursor. Pause/Break or F7 interrupts BASIC.";
  el("mapping").textContent = consoleMode
    ? "Arrows control direction, Space is lower fire, X is upper fire. Drag the photographed stick for direction."
    : "Joystick mode uses the arrows for direction and Space to fire.";
  if (consoleMode) {
    el("video").value = "ntsc";
    el("inputMode").value = "joystick";
  }
}

function memoryOptions() {
  const model = el("machine").value;
  machineConstraints();
  displayStyle();
  for (const badge of document.querySelectorAll(".modelbadge"))
    badge.textContent = el("machine").selectedOptions[0].textContent.replace(
      "Atari ",
      "",
    );
  el("memory").replaceChildren(
    ...models[el("machine").value].map(
      ([kb, id]) => new Option(kb + " KB", id),
    ),
  );
  showMemory();
}

function showMemory() {
  el("ram").textContent = el("memory").selectedOptions[0].textContent;
}
el("machine").onchange = memoryOptions;
el("memory").onchange = showMemory;
el("scan").onchange = displayStyle;
el("full").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.querySelector("main").requestFullscreen();
  } catch {
    status.textContent = "Fullscreen unavailable";
  }
};

document.addEventListener("fullscreenchange", () => {
  el("full").textContent = document.fullscreenElement
    ? "Exit full screen"
    : "Full screen";
});
el("pause").onclick = async () => {
  paused = !paused;
  consoleKeys.disabled = paused;
  keyboard.clearInput();
  el("pause").textContent = paused ? "Resume" : "Pause";
  status.textContent = paused ? "Paused" : "Running";
  if (paused) await audio.suspend();
  else {
    await audio.resume();
    canvas.focus();
  }
};

el("consolePower").onclick = async () => {
  if (booting) return;
  const power = el("consolePower");
  if (power.getAttribute("aria-pressed") === "true" && playing) {
    if (!paused) await el("pause").onclick();
    power.setAttribute("aria-pressed", "false");
    document.getElementById("tube").classList.add("machine-off");
    status.textContent = "Console off";
  } else {
    await button.onclick();
  }
};

async function load(url, json = false) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not load " + url);
  return json ? response.json() : response.arrayBuffer();
}

button.onclick = async () => {
  if (booting) return;
  booting = button.disabled = true;
  status.textContent = "Starting";
  if (playing) {
    playing = false;
    cancelAnimationFrame(frameId);
    if (recorder?.state === "recording") recorder.stop();
    el("shot").disabled = el("record").disabled = true;
    await audio.close();
    keyboard.clearInput();
    paused = false;
    for (const field of hardware) field.disabled = false;
    consoleKeys.disabled = el("pause").disabled = true;
    el("pause").textContent = "Pause";
    el("fps").textContent = el("target").textContent = "—";
    document.querySelector(".idle").hidden = false;
    status.textContent = "Power off";
    button.textContent = "Restart with settings";
  }
  for (const field of hardware) field.disabled = true;
  try {
    audio = new AudioContext();
    if (navigator.userActivation?.isActive) void audio.resume();
    const disk = file.files[0]
      ? await file.files[0].arrayBuffer()
      : config.disk
        ? await load(config.disk)
        : null;
    const emu = await createEmulator();
    let bytesToBoot = disk && new Uint8Array(disk);
    const descriptor = bytesToBoot
      ? identifyMedia(
          bytesToBoot,
          file.files[0]?.name || config.disk || "",
          bytesToBoot.length,
          el("machine").value,
        )
      : { type: 0 };
    if (descriptor.machine && descriptor.machine !== el("machine").value) {
      el("machine").value = descriptor.machine;
      memoryOptions();
    }
    if (descriptor.type === 3)
      bytesToBoot = cartridgeBytes(bytesToBoot, descriptor);
    if (el("machine").value === "5200" && [1, 2].includes(descriptor.type)) {
      el("machine").value = "xl";
      memoryOptions();
    }
    const media = descriptor.type;
    if (media)
      emu.FS.writeFile(
        { 1: "/boot.atr", 2: "/boot.xex", 3: "/boot.car" }[media],
        bytesToBoot,
      );
    if (
      !emu._boot(
        Number(el("memory").value),
        el("video").value === "pal",
        media,
        el("machine").value !== "5200" &&
          (el("basic").value === "auto" ? !disk : el("basic").value === "on"),
      )
    )
      throw new Error("Atari800 failed to initialise");
    currentEmulator = emu;
    if (!driveEnabled) emu._drive_power(0);
    const palette = emu._palette() >>> 2;
    const screen = emu._libatari800_get_screen_ptr();
    const channels = emu._libatari800_get_num_sound_channels();
    const bytes = emu._libatari800_get_sound_sample_size();
    const rate = emu._libatari800_get_sound_frequency();
    const interval = 1000 / emu._libatari800_get_fps();
    let due = performance.now();
    let audioTime = 0,
      frames = 0,
      measured = due;
    el("target").textContent = (1000 / interval).toFixed(2) + " Hz";
    const gain = audio.createGain();
    gain.connect(audio.destination);
    if (canRecord) {
      captureAudio = audio.createMediaStreamDestination();
      gain.connect(captureAudio);
    }

    function setVolume() {
      gain.gain.value =
        (Number(el("volume").value) / 100) * Number(receiverAudible);
    }
    refreshAudioLevel = setVolume;
    el("volume").oninput = setVolume;
    setVolume();

    // Schedule PCM on the audio clock so browser repaint jitter does not interrupt sound.

    function queueAudio() {
      if (audio.state !== "running") return;
      const count =
        emu._libatari800_get_sound_buffer_len() / (channels * bytes);
      if (!count) return;
      const ptr = emu._libatari800_get_sound_buffer();
      const samples =
        bytes === 2
          ? new Int16Array(emu.HEAPU8.buffer, ptr, count * channels)
          : emu.HEAPU8.subarray(ptr, ptr + count * channels);
      const buffer = audio.createBuffer(channels, count, rate);
      for (let c = 0; c < channels; c++) {
        const out = buffer.getChannelData(c);
        for (let i = 0; i < count; i++) {
          const sample = samples[i * channels + c];
          out[i] = bytes === 2 ? sample / 32768 : (sample - 128) / 128;
        }
      }
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(gain);
      if (audioTime < audio.currentTime) audioTime = audio.currentTime + 0.04;
      source.start(audioTime);
      audioTime += buffer.duration;
    }

    // Advance input and audio for every emulated field, then present the newest frame.

    function tick(now) {
      if (paused) {
        due = measured = now;
        frames = 0;
        el("fps").textContent = "0 fps";
        frameId = requestAnimationFrame(tick);
        return;
      }
      if (now - due > 100) due = now;
      if (now >= due) {
        do {
          keyboard.step(emu);
          frames++;
          queueAudio();
          due += interval;
        } while (due <= now);
        for (let y = 0, p = 0; y < canvas.height; y++) {
          for (let x = 0; x < canvas.width; x++) {
            const rgb =
              emu.HEAP32[palette + emu.HEAPU8[screen + y * 384 + x + 24]];
            image.data[p++] = (rgb >> 16) & 255;
            image.data[p++] = (rgb >> 8) & 255;
            image.data[p++] = rgb & 255;
            image.data[p++] = 255;
          }
        }
        context.putImageData(image, 0, 0);
      }
      if (now - measured >= 1000) {
        el("fps").textContent =
          ((frames * 1000) / (now - measured)).toFixed(1) + " fps";
        frames = 0;
        measured = now;
      }
      frameId = requestAnimationFrame(tick);
    }
    playing = true;
    el("shot").disabled = false;
    el("record").disabled = !canRecord;
    status.textContent = "Running";
    el("consolePower").setAttribute("aria-pressed", "true");
    document.getElementById("tube").classList.remove("machine-off");
    consoleKeys.disabled = button.disabled = el("pause").disabled = false;
    for (const field of hardware) field.disabled = false;
    machineConstraints();
    button.textContent = "Restart with settings";
    document.querySelector(".idle").hidden = true;
    if (panel.open) panel.close();
    canvas.focus();
    frameId = requestAnimationFrame(tick);
  } catch (error) {
    if (audio) await audio.close();
    status.textContent = error.message;
    button.disabled = false;
    for (const field of hardware) field.disabled = false;
  } finally {
    booting = false;
  }
};

try {
  [config, scenes] = await Promise.all([
    load("./player.json", true),
    loadSceneCatalog(
      load,
      document.querySelector('meta[name="player-revision"]').content,
    ),
  ]);
  await room.ready;
  if (!(config.machine in models) || !["pal", "ntsc"].includes(config.video))
    throw new Error("Invalid player configuration");
  el("machine").value = config.machine;
  el("video").value = config.video;
  if (config.disk) el("inputMode").value = "joystick";
  restorePreferences(memoryOptions);
  button.disabled = false;
  await button.onclick();
} catch (error) {
  status.textContent = error.message;
}

function unlockAudio() {
  if (audio?.state === "suspended" && !paused) void audio.resume();
}

window.addEventListener("pointerdown", unlockAudio, true);

window.addEventListener("keydown", unlockAudio, true);

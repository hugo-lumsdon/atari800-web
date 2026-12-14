// Each restart owns a fresh WASM instance and an isolated in-memory disk.
// Read heap views on demand because growing WASM memory invalidates them.
export async function startEngine(engine, { model, pal, media, data, basic, options }) {
  const alt = engine === "altirra";
  const { default: create } = alt
    ? await import("./altirra.mjs")
    : await import("./atari800.mjs");
  const core = await create();
  if (alt && options && !core._configure(...options))
    throw new Error("Invalid Altirra settings");
  if (media) core.FS.writeFile(media === 2 ? "/boot.xex" : "/boot.atr", data);
  if (!core._boot(model, pal, media, basic))
    throw new Error((alt ? "Altirra" : "Atari800") + " failed to initialise");
  return alt ? altirra(core) : atari800(core);
}

function altirra(core) {
  const screen = core._screen();
  return {
    // Allow BASIC to consume the previous POKEY interrupt during catch-up frames.
    keyInterval: 4,
    step: core._step,
    fps: core._fps(),
    rate: core._rate(),
    channels: 2,
    bytes: 2,
    samples() {
      return new Int16Array(core.HEAPU8.buffer, core._sound(), core._sound_bytes() / 2);
    },
    render(image) {
      image.data.set(core.HEAPU8.subarray(screen, screen + image.data.length));
    },
  };
}

function atari800(core) {
  const palette = core._palette() >>> 2;
  const screen = core._libatari800_get_screen_ptr();
  const bytes = core._libatari800_get_sound_sample_size();
  return {
    step: core._step,
    fps: core._libatari800_get_fps(),
    rate: core._libatari800_get_sound_frequency(),
    channels: core._libatari800_get_num_sound_channels(),
    bytes,
    samples() {
      const ptr = core._libatari800_get_sound_buffer();
      const length = core._libatari800_get_sound_buffer_len();
      return bytes === 2
        ? new Int16Array(core.HEAPU8.buffer, ptr, length / 2)
        : core.HEAPU8.subarray(ptr, ptr + length);
    },
    render(image) {
      for (let y = 0, p = 0; y < image.height; y++) {
        for (let x = 0; x < image.width; x++) {
          const rgb = core.HEAP32[palette + core.HEAPU8[screen + y * 384 + x + 24]];
          image.data[p++] = (rgb >> 16) & 255;
          image.data[p++] = (rgb >> 8) & 255;
          image.data[p++] = rgb & 255;
          image.data[p++] = 255;
        }
      }
    },
  };
}

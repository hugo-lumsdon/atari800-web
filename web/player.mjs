import createEmulator from './atari800.mjs';

const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d');
const image = context.createImageData(canvas.width, canvas.height);
const button = document.querySelector('button');
const file = document.querySelector('input');
const status = document.querySelector('[role=status]');
const keys = new Set();
const directions = {ArrowUp:1, ArrowDown:2, ArrowLeft:4, ArrowRight:8};
let playing = false;
for (const event of ['keydown','keyup']) {
  window.addEventListener(event, e => {
    if (!playing || !(e.code in directions || e.code === 'Space')) return;
    e.preventDefault();
    if (event === 'keydown') keys.add(e.code);
    else keys.delete(e.code);
  });
}
window.addEventListener('blur', () => keys.clear());

async function load(url, json = false) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load ' + url);
  return json ? response.json() : response.arrayBuffer();
}

button.onclick = async () => {
  button.disabled = file.disabled = true;
  let audio;
  try {
    audio = new AudioContext();
    await audio.resume();
    const config = await load('./player.json', true);
    if (!['xe','xl'].includes(config.machine) || !['pal','ntsc'].includes(config.video))
      throw new Error('Invalid machine or video setting');
    const disk = file.files[0] ? await file.files[0].arrayBuffer() :
      config.disk ? await load(config.disk) : null;
    const emu = await createEmulator();
    if (disk) emu.FS.writeFile('/boot.atr', new Uint8Array(disk));
    if (!emu._boot(config.machine === 'xe', config.video === 'pal', Boolean(disk)))
      throw new Error('Atari800 failed to initialise');
    const palette = emu._palette() >>> 2;
    const screen = emu._libatari800_get_screen_ptr();
    const channels = emu._libatari800_get_num_sound_channels();
    const bytes = emu._libatari800_get_sound_sample_size();
    const rate = emu._libatari800_get_sound_frequency();
    const interval = 1000 / emu._libatari800_get_fps();
    let due = performance.now();
    let audioTime = 0;
    function queueAudio() {
      const count = emu._libatari800_get_sound_buffer_len() / (channels * bytes);
      if (!count) return;
      const ptr = emu._libatari800_get_sound_buffer();
      const samples = bytes === 2 ? new Int16Array(emu.HEAPU8.buffer, ptr, count * channels)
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
      source.connect(audio.destination);
      if (audioTime < audio.currentTime) audioTime = audio.currentTime + .04;
      source.start(audioTime);
      audioTime += buffer.duration;
    }
    function tick(now) {
      if (now - due > 100) due = now;
      if (now >= due) {
        let stick = 0;
        for (const key of keys) stick |= directions[key] || 0;
        do {
          emu._step(stick, keys.has('Space'));
          queueAudio();
          due += interval;
        } while (due <= now);
        for (let y = 0, p = 0; y < canvas.height; y++) {
          for (let x = 0; x < canvas.width; x++) {
            const rgb = emu.HEAP32[palette + emu.HEAPU8[screen + y * 384 + x + 24]];
            image.data[p++] = rgb >> 16 & 255;
            image.data[p++] = rgb >> 8 & 255;
            image.data[p++] = rgb & 255;
            image.data[p++] = 255;
          }
        }
        context.putImageData(image, 0, 0);
      }
      requestAnimationFrame(tick);
    }
    playing = true;
    status.textContent = 'Running · Arrow keys move · Space fires';
    requestAnimationFrame(tick);
  } catch (error) {
    if (audio) await audio.close();
    status.textContent = error.message;
    button.disabled = file.disabled = false;
  }
};

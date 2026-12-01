import createEmulator from './atari800.mjs';

const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d');
const image = context.createImageData(canvas.width, canvas.height);
const el = id => document.getElementById(id);
const button = el('power'), file = el('file'), status = el('status');
const hardware = ['machine','memory','video','basic','file'].map(el);
const keys = new Set(), typed = [];
const directions = {ArrowUp:1, ArrowDown:2, ArrowLeft:4, ArrowRight:8};
const special = {ArrowUp:0x8e,ArrowDown:0x8f,ArrowLeft:0x86,ArrowRight:0x87};
const ascii = {Enter:10,Backspace:8,Tab:9,Escape:27,Delete:127};
const models = {xl:[[64,0]],xe:[[128,1],[320,3],[576,4],[1088,5]],'800':[[48,2]]};
let playing = false, paused = false, frameId, audio, config;
function memoryOptions() {
  el('memory').replaceChildren(...models[el('machine').value].map(([kb,id]) => new Option(kb+' KB',id)));
  showMemory();
}
function showMemory(){ el('ram').textContent = el('memory').selectedOptions[0].textContent; }
el('machine').onchange = memoryOptions;
el('memory').onchange = showMemory;
el('scan').onchange = () => el('tube').classList.toggle('scan',el('scan').checked);
el('full').onclick = async () => {
  try { await el('tube').requestFullscreen(); } catch { status.textContent = 'Fullscreen unavailable'; }
};
function clearInput(){keys.clear();typed.length=0;}
el('inputMode').onchange = () => {
  clearInput();
  el('mapping').hidden = el('inputMode').value !== 'joystick';
  if (playing) canvas.focus();
};
canvas.onkeydown = e => {
  if (!playing || paused || e.metaKey || e.altKey) return;
  if (el('inputMode').value === 'joystick' && (e.code in directions || e.code === 'Space')) {
    keys.add(e.code);
  } else {
    const ch = ascii[e.key] || (e.key.length === 1 && e.key.charCodeAt(0)<128 ? e.key.charCodeAt(0) : 0);
    if (!ch && !special[e.key]) return;
    typed.push([ch,special[e.key] || 0,Number(e.ctrlKey)], [0,0,0]);
  }
  e.preventDefault();
};
canvas.onkeyup = e => keys.delete(e.code);
canvas.onblur = clearInput;
window.addEventListener('blur',clearInput);
el('pause').onclick = async () => {
  paused = !paused;
  clearInput();
  el('pause').textContent = paused ? 'Resume' : 'Pause';
  status.textContent = paused ? 'Paused' : 'Running';
  if (paused) await audio.suspend();
  else { await audio.resume(); canvas.focus(); }
};
async function load(url, json = false) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not load ' + url);
  return json ? response.json() : response.arrayBuffer();
}

button.onclick = async () => {
  if (playing) {
    playing = false;
    cancelAnimationFrame(frameId);
    await audio.close();
    clearInput();
    paused = false;
    for (const field of hardware) field.disabled = false;
    el('pause').disabled = true;
    el('pause').textContent = 'Pause';
    el('fps').textContent = el('target').textContent = '—';
    document.querySelector('.idle').hidden = false;
    status.textContent = 'Power off';
    button.textContent = 'Power on';
    return;
  }
  button.disabled = true;
  for (const field of hardware) field.disabled = true;
  try {
    audio = new AudioContext();
    await audio.resume();
    const disk = file.files[0] ? await file.files[0].arrayBuffer() :
      config.disk ? await load(config.disk) : null;
    const emu = await createEmulator();
    if (disk) emu.FS.writeFile('/boot.atr', new Uint8Array(disk));
    if (!emu._boot(Number(el('memory').value), el('video').value === 'pal', Boolean(disk), el('basic').value === 'auto' ? !disk : el('basic').value === 'on'))
      throw new Error('Atari800 failed to initialise');
    const palette = emu._palette() >>> 2;
    const screen = emu._libatari800_get_screen_ptr();
    const channels = emu._libatari800_get_num_sound_channels();
    const bytes = emu._libatari800_get_sound_sample_size();
    const rate = emu._libatari800_get_sound_frequency();
    const interval = 1000 / emu._libatari800_get_fps();
    let due = performance.now();
    let audioTime = 0, frames = 0, measured = due;
    el('target').textContent = (1000 / interval).toFixed(2) + ' Hz';
    const gain = audio.createGain();
    gain.connect(audio.destination);
    function setVolume(){gain.gain.value = Number(el('volume').value) / 100;}
    el('volume').oninput = setVolume;
    setVolume();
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
      source.connect(gain);
      if (audioTime < audio.currentTime) audioTime = audio.currentTime + .04;
      source.start(audioTime);
      audioTime += buffer.duration;
    }
    function tick(now) {
      if (paused) {
        due = measured = now;
        frames = 0;
        el('fps').textContent = '0 fps';
        frameId = requestAnimationFrame(tick);
        return;
      }
      if (now - due > 100) due = now;
      if (now >= due) {
        let stick = 0;
        for (const key of keys) stick |= directions[key] || 0;
        do {
          emu._step(stick, keys.has('Space'), ...(typed.shift() || [0,0,0]));
          frames++;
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
      if (now - measured >= 1000) {
        el('fps').textContent = (frames * 1000 / (now - measured)).toFixed(1) + ' fps';
        frames = 0;
        measured = now;
      }
      frameId = requestAnimationFrame(tick);
    }
    playing = true;
    status.textContent = 'Running';
    button.disabled = el('pause').disabled = false;
    button.textContent = 'Power off';
    document.querySelector('.idle').hidden = true;
    canvas.focus();
    frameId = requestAnimationFrame(tick);
  } catch (error) {
    if (audio) await audio.close();
    status.textContent = error.message;
    button.disabled = false;
    for (const field of hardware) field.disabled = false;
  }
};

try {
  config = await load('./player.json', true);
  if (!(config.machine in models) || !['pal','ntsc'].includes(config.video)) throw new Error('Invalid player configuration');
  el('machine').value = config.machine;
  el('video').value = config.video;
  memoryOptions();
  if (config.disk) { el('inputMode').value = 'joystick'; el('inputMode').onchange(); }
  button.disabled = false;
} catch (error) { status.textContent = error.message; }

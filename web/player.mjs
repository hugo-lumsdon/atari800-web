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
const panel = el('panel');
el('about').onclick = () => el('credits').showModal();
// Scene landmarks use the same 330 by 305 reference grid regardless of source aspect.
// Each row contains glass, keyboard, console switches, badge, drive slot and dial centres.
const sceneMaps = {
  '130xe-ntsc-monitor': [[118,29,95,113],[94,218,145,47],[166,207,72,10],[96,198,20,11],[259,231,41,13],[[160,163,'volume'],[173,163,'brightness'],[187,163,'contrast'],[199,163,'settings'],[211,163,'power']]],
  '130xe-ntsc-tv': [[108,37,95,116],[83,222,154,48],[166,208,74,13],[90,200,20,10],[273,217,43,12],[[223,57,'tune'],[219,76,'volume'],[226,78,'power']]],
  '130xe-pal-monitor': [[113,22,100,123],[88,223,143,48],[164,209,72,12],[91,200,20,11],[255,238,46,13],[[186,165,'volume'],[196,165,'brightness'],[206,165,'settings'],[216,165,'power']]],
  '130xe-pal-tv': [[92,25,116,125],[33,218,168,57],[132,204,74,13],[46,198,23,12],[238,236,73,15],[[232,72,'volume'],[232,100,'brightness'],[232,125,'tune'],[235,153,'power']]],
  '800-ntsc-monitor': [[100,40,110,128],[87,243,115,39],[210,241,15,35],[106,222,19,16],[249,260,57,13],[[201,185,'power'],[209,185,'volume']]],
  '800-ntsc-tv': [[109,35,83,108],[88,210,114,44],[208,209,16,45],[97,189,20,15],[255,203,46,14],[[216,46,'volume'],[216,79,'tune'],[218,104,'power']]],
  '800-pal-monitor': [[121,22,86,106],[78,210,138,52],[223,208,17,46],[91,186,17,19],[258,176,62,21],[[163,156,'volume'],[175,156,'brightness'],[187,156,'contrast'],[204,156,'power']]],
  '800-pal-tv': [[102,29,97,121],[84,216,119,44],[207,215,16,45],[98,194,18,16],[245,209,69,16],[[224,53,'tune'],[221,125,'volume'],[227,150,'power']]],
  '800xl-ntsc-monitor': [[106,32,95,118],[81,205,143,53],[231,202,15,68],[85,187,17,13],[260,216,51,16],[[219,44,'volume'],[219,68,'brightness'],[219,91,'contrast'],[219,113,'colour'],[219,154,'power']]],
  '800xl-ntsc-tv': [[110,33,93,123],[69,204,145,53],[218,203,15,65],[74,186,15,15],[257,235,59,18],[[223,43,'tune'],[223,76,'volume'],[222,100,'brightness'],[222,120,'contrast'],[224,159,'power']]],
  '800xl-pal-monitor': [[107,26,94,122],[80,201,136,52],[222,199,15,66],[82,184,17,14],[263,202,52,15],[[221,47,'settings'],[221,79,'volume'],[221,100,'brightness'],[221,122,'contrast'],[221,148,'power']]],
  '800xl-pal-tv': [[112,32,86,110],[79,190,142,58],[228,189,14,65],[81,174,19,13],[263,169,53,15],[[216,49,'tune'],[216,124,'volume'],[216,143,'power']]]
};
function place(node,[x,y,width,height]) {
  Object.assign(node.style,{left:x/330*100+'%',top:y/305*100+'%',width:width/330*100+'%',height:height/305*100+'%'});
}
let snowTimer = 0, snowFrame = 0, receiverAudio, hiss;
function speakerLevel() { return Number(el('volume').value)/100; }
function tuneReceiver() {
  if (!el('scan').checked) return;
  const snow = el('snow'), ctx = snow.getContext('2d');
  const pixels = ctx.createImageData(snow.width,snow.height);
  const end = performance.now()+330;
  clearTimeout(snowTimer);
  cancelAnimationFrame(snowFrame);
  snow.hidden = false;
  function paint(now) {
    const strength = Math.max(0,(end-now)/330);
    for(let i=0;i<pixels.data.length;i+=4) {
      const value = Math.random()*245;
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value;
      pixels.data[i+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    snow.style.opacity=String(Math.min(.88,strength));
    if(now<end) snowFrame=requestAnimationFrame(paint);
    else snow.hidden=true;
  }
  paint(performance.now());
  snowTimer=setTimeout(()=>{snow.hidden=true;},350);
  if(!receiverAudio) receiverAudio=new AudioContext();
  const ac=receiverAudio;
  ac.resume().catch(()=>{});
  if(hiss) hiss.stop();
  const buffer=ac.createBuffer(1,Math.ceil(ac.sampleRate*.32),ac.sampleRate);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
  const noise=ac.createBufferSource(), gain=ac.createGain(), filter=ac.createBiquadFilter();
  filter.type='bandpass'; filter.frequency.value=2700; filter.Q.value=.65;
  noise.buffer=buffer;
  gain.gain.setValueAtTime(.12*speakerLevel(),ac.currentTime);
  gain.gain.linearRampToValueAtTime(0,ac.currentTime+.32);
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.onended=()=>{noise.disconnect();filter.disconnect();gain.disconnect();if(hiss===noise) hiss=null;};
  hiss=noise;noise.start();
}
function wireDial(dial,target) {
  const input=el(target);
  if(target==='tune'){dial.onclick=tuneReceiver;return;}
  if(input?.type!=='range') return;
  const label=dial.title;
  const update=value=>{
    input.value=String(value);
    input.dispatchEvent(new Event('input',{bubbles:true}));
    dial.title=label+' · '+input.value+'%';
    el('dialValue').textContent=dial.title;
    el('dialValue').showPopover();
    clearTimeout(wireDial.timer);
    wireDial.timer=setTimeout(()=>el('dialValue').hidePopover(),850);
  };
  dial.onwheel=e=>{e.preventDefault();update(Number(input.value)+(e.deltaY<0?3:-3));};
  let origin,start,dragged;
  dial.onpointerdown=e=>{
    origin=e.clientY;start=Number(input.value);dragged=false;dial.setPointerCapture(e.pointerId);
  };
  dial.onpointermove=e=>{
    if(!dial.hasPointerCapture(e.pointerId))return;
    const delta=origin-e.clientY;
    if(Math.abs(delta)>2)dragged=true;
    if(dragged)update(start+delta);
  };
  const open=dial.onclick;
  dial.onclick=e=>{if(!dragged || !e.detail)open(e);dragged=false;};
  dial.onkeydown=e=>{
    if(['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].includes(e.key)){
      e.preventDefault();update(Number(input.value)+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1));
    }
  };
}

let displayBounds;
const stage = el('stage'), dock = el('dock');
function layoutView() {
  if (!displayBounds) return;
  const mode = el('view').value;
  document.querySelector('main').dataset.view = mode;
  dock.hidden = mode === 'room';
  const [x,y,w,h] = displayBounds;
  const aspect = Number(stage.style.getPropertyValue('--ratio'));
  const available = Math.max(80, innerHeight - dock.offsetHeight - 8);
  if (mode === 'receiver') {
    const width = Math.min(innerWidth * 330 / w, available * aspect * 305 / h);
    Object.assign(stage.style,{width:width+'px',left:(innerWidth/2-width*(x+w/2)/330)+'px',top:(available/2-width/aspect*(y+h/2)/305)+'px',transform:'none'});
  } else {
    for (const prop of ['width','left','top','transform']) stage.style.removeProperty(prop);
  }
  el('cycleView').title='Double-click the picture to change view';
  const parent = mode === 'room' ? stage : dock;
  if(consoleKeys.parentNode !== parent) parent.prepend(consoleKeys);
  for(const key of consoleKeys.children) key.style.order=key.dataset.order;
  if(mode==='room') el('drawer').setAttribute('aria-expanded','false');
  document.querySelector('main').classList.toggle('drawerOpen',mode!=='room' && el('drawer').getAttribute('aria-expanded')==='true');
}
function cycleView() {
  const view=el('view');
  view.selectedIndex=(view.selectedIndex+1)%view.options.length;
  layoutView();
  if(playing) canvas.focus();
}
el('view').onchange=layoutView;
el('cycleView').onclick=cycleView;
el('viewSettings').onclick=()=>panel.showModal();
el('drawer').onclick=()=>{const k=el('drawer');k.setAttribute('aria-expanded',String(k.getAttribute('aria-expanded')!=='true'));layoutView();};
canvas.ondblclick=cycleView;
window.addEventListener('resize',layoutView);
const hostConsole={F2:4,F3:2,F4:1,F5:8,F6:16};
function receiver(style) {
  const model=el('machine').value, standard=el('video').value;
  const id=[{xe:'130xe',xl:'800xl','800':'800'}[model],standard,style].join('-');
  const [glass,keyboard,switches,badge,drive,dials]=sceneMaps[id];
  const stage=el('stage'), photo=el('scene');
  photo.src='backgrounds/'+id+'.webp';
  photo.alt=el('machine').selectedOptions[0].textContent+' · '+standard.toUpperCase()+' '+style;
  const ratio=id==='130xe-pal-tv'?1.5:id==='800-ntsc-monitor'?434/286:1672/941;
  stage.style.setProperty('--ratio',ratio);
  const [gx,gy,gw,gh]=glass;
  const right=Math.max(gx+gw+8,...dials.map(([x])=>x+8));
  const bottom=Math.max(gy+gh+8,...dials.map(([,y])=>y+8));
  displayBounds=[gx-9,Math.max(0,gy-12),right-gx+9,bottom-Math.max(0,gy-12)];
  place(tube,glass);place(el('keyboard'),keyboard);place(consoleKeys,switches);
  place(el('about'),badge);place(el('drive'),drive);
  place(el('settings'),[badge[0]+badge[2],badge[1],model==='xe'?50:40,badge[3]]);
  consoleKeys.style.setProperty('--switch-image','url("'+photo.src+'")');
  consoleKeys.style.setProperty('--switch-size',(330/switches[2]*100)+'% '+(305/switches[3]*100)+'%');
  consoleKeys.style.setProperty('--switch-position',(switches[0]/(330-switches[2])*100)+'% '+(switches[1]/(305-switches[3])*100)+'%');
  const horizontal=model==='xe';
  const order=horizontal?[16,1,2,4,8]:model==='xl'?[8,4,2,1,16]:[1,2,4,8];
  for(const key of consoleKeys.children){
    const i=order.indexOf(Number(key.dataset.bit));
    key.hidden=i<0;key.dataset.order=i;
    const shortcut=Object.keys(hostConsole).find(k=>hostConsole[k]===Number(key.dataset.bit));
    key.title=key.textContent+' ('+shortcut+')';key.setAttribute('aria-keyshortcuts',shortcut);
    Object.assign(key.style,{left:horizontal?100*i/order.length+'%':'0',top:horizontal?'0':100*i/order.length+'%',width:horizontal?100/order.length+'%':'100%',height:horizontal?'100%':100/order.length+'%'});
  }
  el('dials').replaceChildren(...dials.map(([x,y,target])=>{
    const dial=document.createElement('button');
    dial.className='spot';
    dial.title={tune:'Tune television',power:'Power',volume:'Volume',settings:'Display controls',brightness:'Brightness',contrast:'Contrast',colour:'Colour',scan:'Scanlines'}[target];
    dial.setAttribute('aria-label',dial.title);
    place(dial,[x-3.5,y-4,7,8]);
    dial.onclick=()=>{
      if(target==='power') button.click();
      else if(target==='scan') el('scan').click();
      else {panel.showModal(); el(target==='settings'?'scan':target).focus();}
    };
    wireDial(dial,target);
    return dial;
  }));
  layoutView();
}
for(const name of ['brightness','contrast','colour'])
  el(name).oninput=()=>canvas.style.filter='brightness('+el('brightness').value+'%) contrast('+el('contrast').value+'%) saturate('+el('colour').value+'%)';

function displayStyle() {
  const scan = el('scan').checked;
  tube.classList.toggle('scan',scan);
  receiver(scan ? 'tv' : 'monitor');
}
el('video').onchange = displayStyle;
el('settings').onclick = () => panel.showModal();
panel.addEventListener('close', () => { if (playing && !paused) canvas.focus(); });
let captureAudio, recorder, booting = false;
const notice = message => {
  el('notice').textContent = message;
  el('notice').hidden = !message;
};
const tube = el('tube');
for (const type of ['dragenter','dragover','drop']) {
  window.addEventListener(type, event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
}
tube.ondragover = event => {
  event.preventDefault();
  tube.classList.add('drop');
};
tube.ondragleave = () => tube.classList.remove('drop');
tube.ondrop = async event => {
  event.preventDefault();
  tube.classList.remove('drop');
  const files = event.dataTransfer.files;
  if (files.length !== 1 || !/\.atr$/i.test(files[0].name))
    return notice('Drop one Atari disk image (.atr).');
  if (playing || booting) return notice('Power off before replacing the boot disk.');
  file.files = files;
  notice('Drive 1 · ' + files[0].name);
  button.click();
};
el('drive').ondrop = tube.ondrop;
el('drive').ondragover = e => e.preventDefault();
el('drive').onclick = () => { panel.showModal(); if(!file.disabled) file.click(); };
function download(blob, extension) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = 'Atari-' + el('machine').selectedOptions[0].textContent.split(' ').pop() + '-' +
    new Date().toISOString().replace(/[:.]/g,'-') + '.' + extension;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
el('shot').onclick = () => canvas.toBlob(blob => {
  if (blob) download(blob,'png');
  else notice('Screenshot unavailable.');
});
const canRecord = typeof MediaRecorder !== 'undefined' && !!canvas.captureStream;
el('record').onclick = () => {
  if (recorder) { if (recorder.state !== 'inactive') recorder.stop(); return; }
  let stream;
  try {
    stream = canvas.captureStream();
    stream.addTrack(captureAudio.stream.getAudioTracks()[0].clone());
    const active = new MediaRecorder(stream);
    const chunks = [];
    active.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    active.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      if (chunks.length) download(new Blob(chunks,{type:active.mimeType}),
        active.mimeType.includes('mp4') ? 'mp4' : 'webm');
      recorder = null;
      el('record').textContent = 'Record video';
    };
    active.start();
    recorder = active;
    el('record').textContent = 'Stop & save';
    canvas.focus();
  } catch {
    stream?.getTracks().forEach(t => t.stop());
    notice('Video recording is unavailable in this browser.');
  }
};
function memoryOptions() {
  const model = el('machine').value;
  displayStyle();
  for (const badge of document.querySelectorAll('.modelbadge'))
    badge.textContent = el('machine').selectedOptions[0].textContent.replace('Atari ', '');
  el('memory').replaceChildren(...models[el('machine').value].map(([kb,id]) => new Option(kb+' KB',id)));
  showMemory();
}
function showMemory(){ el('ram').textContent = el('memory').selectedOptions[0].textContent; }
el('machine').onchange = memoryOptions;
el('memory').onchange = showMemory;
el('scan').onchange = displayStyle;
el('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.querySelector('main').requestFullscreen();
  } catch { status.textContent = 'Fullscreen unavailable'; }
};
let heldPanel = 0, pendingPanel = 0;
const consoleKeys = el('consoleKeys');
for (const key of consoleKeys.querySelectorAll('button')) {
  const bit = Number(key.dataset.bit);
  key.onpointerdown = event => {
    event.preventDefault();
    key.setPointerCapture(event.pointerId);
    key.classList.add('down');
    heldPanel |= bit;
    pendingPanel |= bit;
  };
  key.onlostpointercapture = () => { heldPanel &= ~bit; key.classList.remove('down'); };
  key.onclick = event => {
    if (!event.detail) pendingPanel |= bit;
    canvas.focus();
  };
}
const keyRows = [
  'Esc 1 2 3 4 5 6 7 8 9 0 < > Backspace Break',
  'Tab Q W E R T Y U I O P - = Return',
  'Ctrl A S D F G H J K L ; + * Caps',
  'Shift Z X C V B N M , . / Shift Inverse',
  'Space'
];
const rawKey = {Caps:0x3c, Inverse:0x27};
let virtualShift = false, virtualCtrl = false;
function paintModifiers() {
  for (const key of el('keyboard').querySelectorAll('[aria-pressed]'))
    key.setAttribute('aria-pressed',key.textContent === 'Shift' ? virtualShift : virtualCtrl);
}
for (const row of keyRows) {
  const line = document.createElement('div');
  line.className = 'keyrow';
  for (const label of row.split(' ')) {
    const key = document.createElement('button');
    key.textContent = key.title = label;
    if (label.length > 1) key.className = 'wide';
    if (label === 'Shift' || label === 'Ctrl') key.setAttribute('aria-pressed','false');
    key.onclick = () => {
      if (!playing || paused) return;
      if (label === 'Shift') virtualShift = !virtualShift;
      else if (label === 'Ctrl') virtualCtrl = !virtualCtrl;
      else {
        const plain = {Esc:27,Return:10,Tab:9,Backspace:8,Space:32};
        const shifted = {'1':'!','2':'"','3':'#','4':'$','5':'%','6':'&','7':"'",'8':'@','9':'(','0':')',',':'[','.':']','/':'?',';':':','+':'\\','*':'^','-':'_','=':'|','<':'Clear','>':'Insert'};
        const c = virtualShift ? shifted[label] || label : label.toLowerCase();
        const code = c === 'Clear' ? 0x76 : c === 'Insert' ? 0x77 : rawKey[label] || 0;
        if (label === 'Break') pendingPanel |= 32;
        else typed.push([plain[label] || (c.length === 1 ? c.charCodeAt(0) : 0),code,Number(virtualCtrl)],[0,0,0]);
        virtualCtrl = virtualShift = false;
      }
      paintModifiers();
      canvas.focus();
    };
    line.append(key);
  }
  el('keyboard').append(line);
}
document.addEventListener('fullscreenchange', () => { el('full').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });
function clearInput(){for(const key of consoleKeys.children) key.classList.remove('down');for(const key of el('keyboard').querySelectorAll('.down')) key.classList.remove('down');keys.clear();typed.length=0;heldPanel=pendingPanel=0;}
el('inputMode').onchange = () => {
  clearInput();
  el('mapping').hidden = el('inputMode').value !== 'joystick';
  if (playing) canvas.focus();
};
canvas.onkeydown = e => {
  if (!playing || paused || e.metaKey || e.altKey) return;
  const bit=hostConsole[e.code];
  if(bit) {
    const key=consoleKeys.querySelector('[data-bit="'+bit+'"]');
    if(!key.hidden){e.preventDefault();if(!e.repeat){heldPanel|=bit;pendingPanel|=bit;key.classList.add('down');} }
    return;
  }
  const legend = {Enter:'Return',Escape:'Esc',Control:'Ctrl',' ':'Space'}[e.key] || (e.key.length===1 ? e.key.toUpperCase() : e.key);
  for (const key of el('keyboard').querySelectorAll('button'))
    if (key.title===legend) {key.classList.add('down');key.dataset.host=e.code;}
  if (el('inputMode').value === 'joystick' && (e.code in directions || e.code === 'Space')) {
    keys.add(e.code);
  } else {
    const ch = ascii[e.key] || (e.key.length === 1 && e.key.charCodeAt(0)<128 ? e.key.charCodeAt(0) : 0);
    if (!ch && !special[e.key]) return;
    typed.push([ch,special[e.key] || 0,Number(e.ctrlKey)], [0,0,0]);
  }
  e.preventDefault();
};
canvas.onkeyup = e => {
  keys.delete(e.code);
  if(hostConsole[e.code]){heldPanel &= ~hostConsole[e.code];consoleKeys.querySelector('[data-bit="'+hostConsole[e.code]+'"]').classList.remove('down');}
  for(const key of el('keyboard').querySelectorAll('.down')) if(key.dataset.host===e.code) key.classList.remove('down');
};
canvas.onblur = clearInput;
window.addEventListener('blur',clearInput);
el('pause').onclick = async () => {
  paused = !paused;
  consoleKeys.disabled = paused;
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
    if (recorder?.state === 'recording') recorder.stop();
    el('shot').disabled = el('record').disabled = true;
    await audio.close();
    clearInput();
    paused = false;
    for (const field of hardware) field.disabled = false;
    consoleKeys.disabled = el('pause').disabled = true;
    el('pause').textContent = 'Pause';
    el('fps').textContent = el('target').textContent = '—';
    document.querySelector('.idle').hidden = false;
    status.textContent = 'Power off';
    button.textContent = 'Power on';
    return;
  }
  booting = button.disabled = true;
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
    if (canRecord) {
      captureAudio = audio.createMediaStreamDestination();
      gain.connect(captureAudio);
    }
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
          emu._step(stick, keys.has('Space'), ...(typed.shift() || [0,0,0]), pendingPanel | (heldPanel & ~8));
          pendingPanel = 0;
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
    el('shot').disabled = false;
    el('record').disabled = !canRecord;
    status.textContent = 'Running';
    consoleKeys.disabled = button.disabled = el('pause').disabled = false;
    button.textContent = 'Power off';
    document.querySelector('.idle').hidden = true;
    if(panel.open) panel.close();
    canvas.focus();
    frameId = requestAnimationFrame(tick);
  } catch (error) {
    if (audio) await audio.close();
    status.textContent = error.message;
    button.disabled = false;
    for (const field of hardware) field.disabled = false;
  } finally { booting = false; }
};

try {
  config = await load('./player.json', true);
  if (!(config.machine in models) || !['pal','ntsc'].includes(config.video)) throw new Error('Invalid player configuration');
  el('machine').value = config.machine;
  el('video').value = config.video;
  memoryOptions();
  displayStyle();
  if (config.disk) { el('inputMode').value = 'joystick'; el('inputMode').onchange(); }
  button.disabled = false;
} catch (error) { status.textContent = error.message; }

// Reuse the exact pixels under each key. A pressed cap travels down into its
// original well while the surrounding case and neighbouring keys stay still.
function pressPhoto(event) {
  const key=event.target.closest('#keyboard button,#consoleKeys button');
  if(!key || !stage.contains(key) || (event.type==='keydown' && !key.classList.contains('down'))) return;
  setCapPhoto(key);
}
function setCapPhoto(key) {
  const face=key.getBoundingClientRect(), photo=el('scene').getBoundingClientRect();
  if(!stage.contains(key) || !face.width || !photo.width) return;
  key.style.setProperty('--cap-photo','url("'+el('scene').src+'")');
  key.style.setProperty('--cap-size',photo.width+'px '+photo.height+'px');
  key.style.setProperty('--cap-position',(photo.left-face.left)+'px '+(photo.top-face.top)+'px');
}
stage.addEventListener('pointerover',pressPhoto);
stage.addEventListener('pointerdown',pressPhoto,true);
canvas.addEventListener('keydown',()=>{for(const key of stage.querySelectorAll('button.down'))setCapPhoto(key);});

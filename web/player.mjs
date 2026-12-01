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
  if(target==='tune'){
    dial.onclick=()=>{
      if(dial.dataset.motion==='turn'){
        dial.dataset.angle=String((Number(dial.dataset.angle||0)+30)%360);
        dial.style.setProperty('--angle',dial.dataset.angle+'deg');
      }
      tuneReceiver();
    };
    return;
  }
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
  
  dial.onclick=e=>{if(!dragged || !e.detail)update(Number(input.value)>=Number(input.max)?Number(input.min):Number(input.value)+5);dragged=false;};
  dial.onkeydown=e=>{
    if(['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].includes(e.key)){
      e.preventDefault();update(Number(input.value)+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1));
    }
  };
}

let displayBounds, controls;
const stage = el('stage');
function layoutView() {
  if (!displayBounds) return;
  const mode = el('view').value;
  document.querySelector('main').dataset.view = mode;
  const [x,y,w,h] = displayBounds;
  const aspect = Number(stage.style.getPropertyValue('--ratio'));
  const available = Math.max(80, innerHeight - 4);
  if (mode === 'receiver') {
    const width = Math.min(innerWidth * 330 / w, available * aspect * 305 / h);
    Object.assign(stage.style,{width:width+'px',left:(innerWidth/2-width*(x+w/2)/330)+'px',top:(available/2-width/aspect*(y+h/2)/305)+'px',transform:'none'});
  } else {
    for (const prop of ['width','left','top','transform']) stage.style.removeProperty(prop);
  }
  const floating=el('drawer').getAttribute('aria-expanded')==='true';
  el('keyWindow').hidden=!floating;
  const parent=floating?el('keyScene'):stage;
  if(consoleKeys.parentNode!==parent) parent.append(el('keyboard'),consoleKeys);
  if(floating) clampKeyboard();
  alignPanel();

}
function clampKeyboard(x,y) {
  const win=el('keyWindow'), box=win.getBoundingClientRect();
  win.style.left=Math.max(0,Math.min(x??box.left,innerWidth-box.width))+'px';
  win.style.top=Math.max(0,Math.min(y??box.top,innerHeight-box.height))+'px';
}
let grab;
el('grip').onpointerdown=e=>{
  if(e.target!==el('grip'))return;
  const box=el('keyWindow').getBoundingClientRect();
  grab=[e.clientX-box.left,e.clientY-box.top];
  e.target.setPointerCapture(e.pointerId);
};
el('grip').onpointermove=e=>{if(grab)clampKeyboard(e.clientX-grab[0],e.clientY-grab[1]);};
el('grip').onlostpointercapture=()=>{grab=null;};
el('hideKeys').onclick=()=>el('drawer').click();
function cycleView() {
  const view=el('view');
  view.selectedIndex=(view.selectedIndex+1)%view.options.length;
  layoutView();
  if(playing) canvas.focus();
}
el('view').onchange=layoutView;
const menu=el('displayMenu');
function closeMenu() {
  menu.hidden=true;
}
function openMenu(x,y) {
  menu.hidden=false;
  const rect=tube.getBoundingClientRect();
  const left=Math.max(0,Math.min(x??rect.right-menu.offsetWidth,innerWidth-menu.offsetWidth));
  const top=Math.max(0,Math.min(y??rect.bottom-menu.offsetHeight,innerHeight-menu.offsetHeight));
  Object.assign(menu.style,{left:left+'px',top:top+'px'});
  for(const item of menu.querySelectorAll('[data-view]'))item.setAttribute('aria-pressed',String(item.dataset.view===el('view').value));
  menu.querySelector('[aria-pressed="true"]').focus();
}
function alignPanel() {
  const glass=tube.getBoundingClientRect();
  // Scale the OSD with the receiver so controls fit inside its glass.
  const scale=Math.min(1,glass.width/345,glass.height/240);
  Object.assign(panel.style,{left:(glass.left+glass.width/2)+'px',top:(glass.top+glass.height/2)+'px',width:(glass.width/scale*.93)+'px',maxHeight:(glass.height/scale*.89)+'px',transform:'translate(-50%,-50%) scale('+scale+')'});
}
function openSettings(){
  closeMenu();alignPanel();panel.showModal();
}
for(const item of menu.querySelectorAll('[data-view]'))item.onclick=()=>{
  el('view').value=item.dataset.view;closeMenu();layoutView();canvas.focus();
};
tube.addEventListener('contextmenu',e=>{e.preventDefault();openMenu(e.clientX,e.clientY);});
canvas.addEventListener('keydown',e=>{
  if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){
    e.preventDefault();e.stopImmediatePropagation();openMenu();
  }
},true);
document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))closeMenu();});
menu.onkeydown=e=>{if(e.key==='Escape'){closeMenu();canvas.focus();}};

el('viewSettings').onclick=openSettings;
el('drawer').onclick=()=>{closeMenu();const k=el('drawer');k.setAttribute('aria-expanded',String(k.getAttribute('aria-expanded')!=='true'));layoutView();};
const aids=el('accessibility');
function highlight(on){
  document.documentElement.classList.toggle('controlHints',on);
  aids.setAttribute('aria-pressed',String(on));
}
highlight(localStorage.getItem('controlHints')==='true');
aids.onclick=()=>{
  const on=aids.getAttribute('aria-pressed')!=='true';
  highlight(on);localStorage.setItem('controlHints',String(on));
};
window.addEventListener('resize',layoutView);
const hostConsole={F2:4,F3:2,F4:1,F5:8,F6:16};
// Position and extent of the actual luminous lens, in scene coordinates.
const lamps={
  '130xe-ntsc-monitor':[210.25,156.6,3.1,4.1],
  '130xe-pal-monitor':[204.5,163.4,2.8,4],
  '130xe-pal-tv':[237.3,152.4,2.7,3.3],
  '800-pal-monitor':[203.8,147.8,2.8,4],
  '800-pal-tv':[224.4,148.4,2,3],
  '800xl-ntsc-tv':[223.5,159.8,3,3.8],
  '800xl-pal-monitor':[225.8,145.7,2.8,4],
  '800xl-pal-tv':[216.7,136.6,2.9,4.3]
};
function syncStandby(){
  const off=tube.classList.contains('standby');
  const lamp=el('standbyLamp');
  lamp.hidden=!off||!lamps[stage.dataset.scene];
  el('screenPower').setAttribute('aria-pressed',String(off));
  for(const button of el('dials').querySelectorAll('[data-control=standby]'))
    button.setAttribute('aria-pressed',String(off));
}
function switchReceiver(){
  tube.classList.toggle('standby');
  syncStandby();
}
el('screenPower').onclick=()=>{switchReceiver();closeMenu();canvas.focus();};
function receiver(style) {
  const model=el('machine').value, standard=el('video').value;
  const id=[{xe:'130xe',xl:'800xl','800':'800'}[model],standard,style].join('-');
  const [glass,keyboard,switches,badge,drive,dials]=sceneMaps[id];
  const stage=el('stage'), photo=el('scene');
  stage.dataset.scene=id;
  if(lamps[id])place(el('standbyLamp'),lamps[id]);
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

  consoleKeys.style.setProperty('--switch-image','url("'+photo.src+'")');
  consoleKeys.style.setProperty('--switch-size',(330/switches[2]*100)+'% '+(305/switches[3]*100)+'%');
  consoleKeys.style.setProperty('--switch-position',(switches[0]/(330-switches[2])*100)+'% '+(switches[1]/(305-switches[3])*100)+'%');
  const map=controls[id];
  mapPhotoKeys(map.keys);
  const crop=el('keyCrop'), detail=el('keyScene');
  const cx=Math.min(keyboard[0],switches[0])-5, cy=Math.min(keyboard[1],switches[1])-4;
  const cw=Math.max(keyboard[0]+keyboard[2],switches[0]+switches[2])-cx+5;
  const ch=Math.max(keyboard[1]+keyboard[3],switches[1]+switches[3])-cy+4;
  crop.style.aspectRatio=String(ratio*(cw/330)/(ch/305));
  Object.assign(detail.style,{width:330/cw*100+'%',height:305/ch*100+'%',left:-cx/cw*100+'%',top:-cy/ch*100+'%'});
  el('keyPhoto').src=photo.getAttribute('src');
  el('dials').replaceChildren(...map.dials.map(([target,points])=>{
    const dial=document.createElement('button');
    dial.className='spot dial';
    dial.title={tune:'Tune television',standby:'Display standby',hhold:'Horizontal hold',vhold:'Vertical hold',tint:'Tint',volume:'Volume',brightness:'Brightness',contrast:'Contrast',colour:'Colour'}[target];
    dial.setAttribute('aria-label',dial.title);
    placeOutline(dial,points);
    dial.style.borderRadius='0';
    dial.onclick=()=>{
      if(target==='standby') switchReceiver();
      else {openSettings();el(target).focus();}
    };
    dial.dataset.control=target;
    dial.dataset.motion=target==='standby'?'rock':id==='800xl-pal-tv'?'slide':
      id==='800-pal-tv'&&target==='tune'&&points[0][1]<85?'push':'turn';
    dial.addEventListener('pointerdown',()=>{
      dial.classList.add('touching');
      clearTimeout(dial.touchTimer);
      dial.touchTimer=setTimeout(()=>dial.classList.remove('touching'),160);
    });
    wireDial(dial,target);
    return dial;
  }));
  syncStandby();
  prepareFeedback();
  for(const dial of el('dials').children){const input=el(dial.dataset.control);if(input?.type==='range')knobAngle(input);}
  layoutView();
}
for(const name of ['brightness','contrast','colour','tint'])
  el(name).oninput=()=>canvas.style.filter='brightness('+el('brightness').value+'%) contrast('+el('contrast').value+'%) saturate('+el('colour').value+'%) hue-rotate('+el('tint').value+'deg)';

for(const id of ['hhold','vhold'])el(id).oninput=()=>{canvas.style.transform='translate('+el('hhold').value+'%,'+el('vhold').value+'%)';};
function displayStyle() {
  const scan = el('scan').checked;
  tube.classList.toggle('scan',scan);
  receiver(scan ? 'tv' : 'monitor');
}
el('video').onchange = displayStyle;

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
function mediaType(bytes) {
  if(bytes.length>=16 && bytes[0]===0x96 && bytes[1]===0x02)return 1;
  if(bytes.length>=6 && bytes[0]===255 && bytes[1]===255)return 2;
  throw new Error('Choose an Atari executable (XEX) or an ATR disk image.');
}
const workstation=document.querySelector('main');
workstation.ondragover=event=>{
  if(event.dataTransfer.types.includes('Files'))event.preventDefault();
};
workstation.ondrop=async event=>{
  event.preventDefault();
  const files=event.dataTransfer.files;
  if(files.length!==1)return notice('Drop one Atari executable or disk image.');
  if(booting)return notice('The computer is starting.');
  const droppedFile=files[0];
  try {mediaType(new Uint8Array(await droppedFile.slice(0,16).arrayBuffer()));}
  catch(error){return notice(error.message);}
  // The browser only exposes the drag data store during the drop dispatch.
  const transfer=new DataTransfer();
  transfer.items.add(droppedFile);
  file.files=transfer.files;
  notice('');
  button.click();
};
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
const keyTemplates=new Map();
for(const key of el('keyboard').querySelectorAll('button')) keyTemplates.set(key.textContent,key);
function placeOutline(node,points){
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
    place(node,[x,y,w,h]);
    node.style.clipPath='polygon('+points.map(([px,py])=>((px-x)/w*100)+'% '+((py-y)/h*100)+'%').join(',')+')';
}
function mapPhotoKeys(outlines) {
  const keyboard=el('keyboard');
  keyboard.replaceChildren();
  for(const key of consoleKeys.children) key.hidden=true;
  for(const [name,points] of outlines) {
    let key=Array.from(consoleKeys.children).find(k=>k.textContent===name);
    if(key) {
      key.hidden=false;
      const shortcut=Object.keys(hostConsole).find(k=>hostConsole[k]===Number(key.dataset.bit));
      key.title=name+' ('+shortcut+')';
    } else {
      const template=keyTemplates.get(name);
      if(!template)continue;
      key=template.cloneNode(false);
      key.textContent=name;
      key.onclick=template.onclick;
      keyboard.append(key);
    }
    placeOutline(key,points);
  }
  for(const layer of [keyboard,consoleKeys]) place(layer,[0,0,330,305]);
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
  if(booting)return;
  booting=button.disabled=true;
  status.textContent='Starting';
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
    button.textContent = 'Restart with settings';
  }
  booting = button.disabled = true;
  for (const field of hardware) field.disabled = true;
  try {
    audio = new AudioContext();
    if(navigator.userActivation?.isActive) void audio.resume();
    const disk = file.files[0] ? await file.files[0].arrayBuffer() :
      config.disk ? await load(config.disk) : null;
    const emu = await createEmulator();
    const bytesToBoot=disk && new Uint8Array(disk);
    const media=bytesToBoot?mediaType(bytesToBoot):0;
    if(media)emu.FS.writeFile(media===2?'/boot.xex':'/boot.atr',bytesToBoot);
    if (!emu._boot(Number(el('memory').value), el('video').value === 'pal', media, el('basic').value === 'auto' ? !disk : el('basic').value === 'on'))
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
      if(audio.state!=='running')return;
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
    for(const field of hardware) field.disabled=false;
    button.textContent = 'Restart with settings';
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
  [config,controls] = await Promise.all([load('./player.json',true),load('./controls.json',true)]);
  if (!(config.machine in models) || !['pal','ntsc'].includes(config.video)) throw new Error('Invalid player configuration');
  el('machine').value = config.machine;
  el('video').value = config.video;
  memoryOptions();
  displayStyle();
  if (config.disk) { el('inputMode').value = 'joystick'; el('inputMode').onchange(); }
  button.disabled = false;
  await button.onclick();
} catch (error) { status.textContent = error.message; }

// Reuse the exact pixels under each key. A pressed cap travels down into its
// original well while the surrounding case and neighbouring keys stay still.
// Crop feedback from the active photograph so both keyboard views share the same key face.
function prepareFeedback(){
  const photo=el('scene');
  if(!photo.complete||!photo.naturalWidth)return;
  for(const button of document.querySelectorAll('#keyboard button,#consoleKeys button:not([hidden]),#dials button')){
    const x=parseFloat(button.style.left)*photo.naturalWidth/100;
    const y=parseFloat(button.style.top)*photo.naturalHeight/100;
    const w=parseFloat(button.style.width)*photo.naturalWidth/100;
    const h=parseFloat(button.style.height)*photo.naturalHeight/100;
    if(!(w>0&&h>0))continue;
    const cell=document.createElement('canvas');
    cell.width=Math.ceil(w);cell.height=Math.ceil(h);
    const ctx=cell.getContext('2d');
    ctx.drawImage(photo,x,y,w,h,0,0,cell.width,cell.height);
    if(!button.dataset.control){
      const travel=Math.max(1,Math.round(h*.13));
      ctx.fillStyle='rgba(15,11,9,.70)';ctx.fillRect(0,0,w,h);
      ctx.filter='brightness(.85)';
      ctx.drawImage(photo,x,y,w,h,0,travel,w,h-travel);
    }
    button.style.setProperty('--feedback','url('+cell.toDataURL()+')');
  }
}
el('scene').addEventListener('load',prepareFeedback);
document.addEventListener('pointerdown',e=>{
  const key=e.target.closest('#keyboard button,#consoleKeys button');
  if(key){key.classList.add('pressedPhoto');clearTimeout(key.releaseTimer);
    key.releaseTimer=setTimeout(()=>key.classList.remove('pressedPhoto'),120);}
});
function knobAngle(input){
  for(const dial of el('dials').children)if(dial.dataset.control===input.id)
    {
      const fraction=(input.value-input.defaultValue)/(input.max-input.min);
      dial.style.setProperty('--angle',fraction*240+'deg');
      dial.style.setProperty('--travel',fraction*35+'%');
    }
}
document.addEventListener('input',e=>{if(e.target.type==='range')knobAngle(e.target);});
function unlockAudio(){if(audio?.state==='suspended' && !paused)void audio.resume();}
window.addEventListener('pointerdown',unlockAudio,true);
window.addEventListener('keydown',unlockAudio,true);

// Each hosted player keeps its own preferences on a shared GitHub Pages origin.
const storageKey = "atari800.preferences.v1:" + new URL(".", location.href).pathname;
const field = (id) => document.getElementById(id);
const fields = "engine machine memory video basic view inputMode inputMode2 scan brightness contrast colour tint hhold vhold volume".split(" ");
export const altFields = ["altFast", "altStereo", "altDrive", "altQuality", "altArtifact", "altFilters", "altCrop"];
fields.push(...altFields);

export function altOptions() {
  return altFields.map(id => {
    const control = field(id);
    return Number(control.type === "checkbox" ? control.checked : control.value);
  });
}

// Existing users already have a machine profile. Only welcome new visitors.
export function firstVisit() {
  try {
    const seen = storageKey + ":welcomed";
    if (localStorage.getItem(storageKey) || localStorage.getItem(seen)) return false;
    localStorage.setItem(seen, "1");
    return true;
  } catch {
    return false;
  }
}

export function restorePreferences(refreshMemory) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey)) || {};
  } catch {
    saved = {};
  }
  if (new URL(location.href).searchParams.get("scene") === "130xe-ntsc-tv") {
    Object.assign(saved, { machine: "xe", video: "ntsc", scan: true, view: "room", keyboardOpen: false });
  }
  for (const id of fields) {
    const control = field(id);
    const value = saved[id];
    if (control.type === "checkbox") {
      if (typeof value === "boolean") control.checked = value;
    } else if (control.type === "range") {
      if (typeof value === "string" && value.trim() && Number.isFinite(Number(value)))
        control.value = value;
    } else if (Array.from(control.options).some(option => option.value === value)) {
      control.value = value;
    }
    // Rebuild the model-specific RAM choices before restoring the saved size.
    if (id === "machine") refreshMemory();
  }
  for (const id of ["brightness", "hhold"]) field(id).dispatchEvent(new Event("input"));
  field("inputMode").dispatchEvent(new Event("change"));
  field("memory").dispatchEvent(new Event("change"));
  field("scan").dispatchEvent(new Event("change"));

  const drawer = field("drawer");
  const win = field("keyWindow");
  if (saved.keyboardOpen === true && !drawer.hidden) {
    drawer.click();
    if (Number.isFinite(saved.keyboardX) && Number.isFinite(saved.keyboardY)) {
      win.style.left = Math.max(0, Math.min(saved.keyboardX, innerWidth - win.offsetWidth)) + "px";
      win.style.top = Math.max(0, Math.min(saved.keyboardY, innerHeight - win.offsetHeight)) + "px";
    }
  }

  function save(event) {
    if (event.type !== "keyboardlayout" && !fields.includes(event.target.id)) return;
    const values = Object.fromEntries(fields.map(id => {
      const control = field(id);
      return [id, control.type === "checkbox" ? control.checked : control.value];
    }));
    values.keyboardOpen = !win.hidden;
    values.keyboardX = parseFloat(win.style.left) || 0;
    values.keyboardY = parseFloat(win.style.top) || 0;
    try {
      localStorage.setItem(storageKey, JSON.stringify(values));
    } catch {
      // The emulator is still usable when the browser disables persistent storage.
    }
  }
  document.addEventListener("keyboardlayout", save);
  document.addEventListener("input", save);
  document.addEventListener("change", save);
}

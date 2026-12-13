import { firstVisit } from "./preferences.mjs";
import { el, canvas } from "./elements.mjs";

// Keep draft choices separate until Apply so Escape never changes the machine.
export function createQuickSwitch() {
  const open = el("quickSwitch");
  const dialog = el("switchPanel");
  const form = el("switchForm");
  const fields = ["engine", "machine", "video", "scan", "view"];
  const labels = ["Engine", "Computer", "Region", "Display", "Zoom"];
  const hint = el("switchHint");
  const apply = el("applySwitch");
  let running;

  function choices(id) {
    if (id === "scan") return [["tv", "TV"], ["monitor", "Monitor"]];
    if (id === "video") return [["pal", "PAL · UK"], ["ntsc", "NTSC · US"]];
    return Array.from(el(id).options, option => [
      option.value, option.text.replace(/^Atari | \(experimental\)$/g, ""),
    ]);
  }

  for (const [index, id] of fields.entries()) {
    const group = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = labels[index];
    group.append(legend);
    for (const [value, caption] of choices(id)) {
      const label = document.createElement("label");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = id;
      radio.value = value;
      label.append(radio, caption);
      group.append(label);
    }
    el("quickInput").before(group);
  }

  const read = id => id === "scan" ? (el(id).checked ? "tv" : "monitor") : el(id).value;
  const draft = id => form.elements.namedItem(id).value;
  const profile = get => ["engine", "machine", "video"].map(get).join("/");
  const restart = () => profile(draft) !== running;

  function describe() {
    const reboot = restart();
    apply.textContent = reboot ? "Switch and restart" : "Apply";
    hint.textContent = reboot
      ? "Cold restart with the current file. Unsaved progress will be lost."
      : "Only TV uses scanlines. Display and zoom changes keep play running.";
  }

  open.onclick = () => {
    for (const id of fields) form.elements.namedItem(id).value = read(id);
    describe();
    dialog.showModal();
    form.querySelector("input:checked").focus();
  };

  form.onchange = describe;
  el("cancelSwitch").onclick = () => dialog.close();
  dialog.onclose = () => canvas.focus();
  form.onsubmit = event => {
    event.preventDefault();
    const reboot = restart();
    for (const id of fields) {
      if (read(id) === draft(id)) continue;
      if (id === "scan") el(id).checked = draft(id) === "tv";
      else el(id).value = draft(id);
      el(id).dispatchEvent(new Event("change", { bubbles: true }));
    }
    dialog.close();
    if (reboot) el("power").click();
  };

  return {
    starting() {
      open.disabled = true;
      running = null;
    },
    ready(success) {
      open.disabled = false;
      if (!success) return;
      running = profile(read);
      if (firstVisit()) open.click();
    },
  };
}

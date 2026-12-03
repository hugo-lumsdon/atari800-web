// User rooms are local to this hosted player. Small placement settings use
// localStorage; the photo is a Blob in IndexedDB, never sent to a server.
import { forgetPhoto, projectRectangle } from "./photo-scene.mjs";

const scope = new URL(".", location.href).pathname;
const storageKey = "atari800.room.v1:" + scope;
const empty = () => ({ placements: {}, backgroundFit: "cover" });
const el = (id) => document.getElementById(id);

function validate(value) {
  if (!value || value.version !== 1)
    throw new Error("Unsupported room configuration.");
  const placements = {};
  for (const [id, rect] of Object.entries(value.placements || {})) {
    if (
      !/^[a-z0-9-]+$/.test(id) ||
      !Array.isArray(rect) ||
      rect.length !== 4 ||
      !rect.every((n) => Number.isFinite(n) && Math.abs(n) <= 20000) ||
      rect[2] < 20 ||
      rect[3] < 20
    )
      throw new Error("Invalid equipment placement.");
    placements[id] = rect;
  }
  return {
    placements,
    backgroundFit: value.backgroundFit === "contain" ? "contain" : "cover",
  };
}

function photoStore(write, blob) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("atari800.userRooms", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("photos");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction(
        "photos",
        write ? "readwrite" : "readonly",
      );
      const store = transaction.objectStore("photos");
      const request = write
        ? blob
          ? store.put(blob, scope)
          : store.delete(scope)
        : store.get(scope);
      transaction.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}

export function createRoomEditor({ refresh, preview, notice }) {
  let current = empty();
  let photo, photoURL, selected, map, drag, frame;
  let editing = false;
  let photoRequest = 0;
  const overlay = el("placementEditor");
  const select = el("equipmentChoice");

  function save() {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ version: 1, ...current, background: undefined }),
      );
    } catch {
      notice("Browser storage is unavailable. Export the setup to keep it.");
    }
  }

  async function setPhoto(blob, persist = true, render = true) {
    const request = ++photoRequest;
    const nextURL = blob ? URL.createObjectURL(blob) : null;
    try {
      if (blob) {
        const image = new Image();
        image.src = nextURL;
        await image.decode();
      }
    } catch {
      URL.revokeObjectURL(nextURL);
      throw new Error("The background could not be decoded as an image.");
    }
    if (request !== photoRequest) {
      if (nextURL) URL.revokeObjectURL(nextURL);
      return;
    }
    const previousURL = photoURL;
    photo = blob;
    photoURL = nextURL;
    current.background = photoURL ? { image: photoURL } : undefined;
    if (persist && request === photoRequest) {
      save();
      try {
        await photoStore(true, blob);
      } catch {
        notice(
          "The photo works for this visit. Export the setup to keep a copy.",
        );
      }
    }
    if (render && request === photoRequest) await refresh();
    if (previousURL) {
      forgetPhoto(previousURL);
      URL.revokeObjectURL(previousURL);
    }
  }

  const ready = (async () => {
    try {
      current = validate(JSON.parse(localStorage.getItem(storageKey)));
    } catch {
      /* First visit or invalid saved data. */
    }
    el("roomFit").value = current.backgroundFit;
    try {
      const saved = await photoStore(false);
      if (saved) await setPhoto(saved, false, false);
    } catch {
      /* Private browsing may disable IndexedDB. */
    }
  })();

  function groups() {
    if (!map) return [];
    const unique = new Map();
    for (const [role, item] of Object.entries(map.hardware)) {
      if (item.attachment) continue;
      const id = item.id;
      if (!unique.has(id)) unique.set(id, { id, role, item, members: [] });
      unique.get(id).members.push(item);
    }
    return [...unique.values()];
  }

  function selection() {
    return groups().find((group) => group.id === selected);
  }

  function drawHandles() {
    if (!editing || !map || drag) return;
    const items = groups();
    if (!items.some((group) => group.id === selected)) selected = items[0]?.id;
    select.replaceChildren(
      ...items.map(
        (group) =>
          new Option(
            group.role[0].toUpperCase() + group.role.slice(1),
            group.id,
          ),
      ),
    );
    select.value = selected;
    overlay.replaceChildren(
      ...items.map((group) => {
        const [x, y, w, h] = group.item.placement;
        const crop = group.item.editBounds ||
          group.item.inputCrop || [0, 0, 1, 1];
        const frameRect = projectRectangle(group.item.placement, crop);
        const button = document.createElement("button");
        button.className = "equipmentHandle";
        button.dataset.package = group.id;
        button.setAttribute("aria-label", "Position " + group.role);
        button.setAttribute("aria-pressed", String(group.id === selected));
        Object.assign(button.style, {
          left: (frameRect[0] / map.canvas[0]) * 100 + "%",
          top: (frameRect[1] / map.canvas[1]) * 100 + "%",
          width: (frameRect[2] / map.canvas[0]) * 100 + "%",
          height: (frameRect[3] / map.canvas[1]) * 100 + "%",
        });
        const corner = document.createElement("span");
        corner.className = "resizeCorner";
        corner.title = "Drag to resize";
        button.append(corner);
        button.onpointerdown = (event) => {
          event.preventDefault();
          selected = group.id;
          select.value = selected;
          for (const handle of overlay.children)
            handle.setAttribute("aria-pressed", String(handle === button));
          const board = el("stage").getBoundingClientRect();
          drag = {
            button,
            pointer: event.pointerId,
            start: [event.clientX, event.clientY],
            rect: [...group.item.placement],
            scale: [map.canvas[0] / board.width, map.canvas[1] / board.height],
            resize: event.target === corner,
            members: group.members,
          };
          button.setPointerCapture(event.pointerId);
        };
        button.onpointermove = (event) => {
          if (!drag || drag.button !== button) return;
          const [x, y, width, height] = drag.rect;
          const dx = (event.clientX - drag.start[0]) * drag.scale[0];
          const dy = (event.clientY - drag.start[1]) * drag.scale[1];
          let next;
          if (drag.resize) {
            const minimum = 40 / Math.min(width * crop[2], height * crop[3]);
            const maximum = Math.min(
              (map.canvas[0] * 2) / width,
              (map.canvas[1] * 2) / height,
            );
            const ratio = Math.max(
              minimum,
              Math.min(
                maximum,
                1 + Math.max(dx / (width * crop[2]), dy / (height * crop[3])),
              ),
            );
            next = [
              x + crop[0] * width * (1 - ratio),
              y + crop[1] * height * (1 - ratio),
              width * ratio,
              height * ratio,
            ];
          } else
            next = [
              Math.max(
                -width * crop[2] + 40,
                Math.min(map.canvas[0] - 40, x + crop[0] * width + dx),
              ) -
                crop[0] * width,
              Math.max(
                -height * crop[3] + 40,
                Math.min(map.canvas[1] - 40, y + crop[1] * height + dy),
              ) -
                crop[1] * height,
              width,
              height,
            ];
          for (const item of drag.members) current.placements[item.id] = next;
          const nextFrame = projectRectangle(next, crop);
          Object.assign(button.style, {
            left: (nextFrame[0] / map.canvas[0]) * 100 + "%",
            top: (nextFrame[1] / map.canvas[1]) * 100 + "%",
            width: (nextFrame[2] / map.canvas[0]) * 100 + "%",
            height: (nextFrame[3] / map.canvas[1]) * 100 + "%",
          });
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(() => preview(current));
        };
        button.onlostpointercapture = async () => {
          if (!drag || drag.button !== button) return;
          drag = null;
          cancelAnimationFrame(frame);
          save();
          await refresh();
        };
        button.onkeydown = async (event) => {
          const direction = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
          }[event.key];
          if (!direction) return;
          event.preventDefault();
          const [x, y, w, h] = group.item.placement;
          const step = event.shiftKey ? 10 : 1;
          for (const item of group.members)
            current.placements[item.id] = [
              x + direction[0] * step,
              y + direction[1] * step,
              w,
              h,
            ];
          save();
          await refresh();
          overlay.querySelector('[data-package="' + group.id + '"]')?.focus();
        };
        return button;
      }),
    );
  }

  function finish() {
    editing = false;
    overlay.hidden = el("layoutToolbar").hidden = true;
    el("stage").classList.remove("editingLayout");
    el("stage").querySelector("canvas")?.focus();
  }

  el("arrangeRoom").onclick = () => {
    el("panel").close();
    el("view").value = "room";
    el("view").dispatchEvent(new Event("change", { bubbles: true }));
    editing = true;
    overlay.hidden = el("layoutToolbar").hidden = false;
    el("stage").classList.add("editingLayout");
    document.dispatchEvent(new Event("layoutedit"));
    drawHandles();
  };
  el("finishLayout").onclick = finish;
  select.onchange = () => {
    selected = select.value;
    drawHandles();
  };
  el("restoreEquipment").onclick = async () => {
    for (const item of selection()?.members || [])
      delete current.placements[item.id];
    save();
    await refresh();
  };
  el("roomPhoto").onchange = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      await setPhoto(file);
      save();
    } catch (error) {
      notice(error.message);
    }
  };
  el("roomFit").onchange = async () => {
    current.backgroundFit = el("roomFit").value;
    save();
    await refresh();
  };
  el("resetRoom").onclick = async () => {
    current = empty();
    el("roomFit").value = "cover";
    save();
    await setPhoto(null);
  };
  el("exportRoom").onclick = async () => {
    const configuration = {
      version: 1,
      placements: current.placements,
      backgroundFit: current.backgroundFit,
    };
    if (photo)
      configuration.photo = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(photo);
      });
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(configuration, null, 2)], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "atari-room.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  el("importRoom").onchange = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    const previous = current;
    try {
      const configuration = JSON.parse(await file.text());
      const next = validate(configuration);
      let importedPhoto;
      if (configuration.photo) {
        if (
          !/^data:image\/(png|jpeg|webp|gif|avif);base64,/i.test(
            configuration.photo,
          )
        )
          throw new Error("Unsupported background image in setup.");
        importedPhoto = await (await fetch(configuration.photo)).blob();
      }
      current = next;
      await setPhoto(importedPhoto);
      el("roomFit").value = current.backgroundFit;
      save();
    } catch (error) {
      current = previous;
      notice(error.message);
    }
  };
  document.addEventListener("scenechange", (event) => {
    map = event.detail;
    drawHandles();
  });
  document.addEventListener("keydown", (event) => {
    if (editing && event.key === "Escape") {
      event.preventDefault();
      finish();
    }
  });
  return {
    ready,
    get current() {
      return current;
    },
  };
}

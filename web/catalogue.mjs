import { el } from "./elements.mjs";

// The live repository tree supplies each binary's identity. Only show versions
// checked against the bundled OS. A changed upstream binary needs a new check.
const collections = [
  {
    repo: "EricCarrGH/BASICProjects",
    kind: "Games",
    entries: [
      [
        "StarRunner/StarRunner.XEX",
        "Star Runner",
        "Eric Carr",
        48,
        "both",
        "774e4c981a633b8d409667c6c65240c080b7de68",
      ],
      [
        "Jumpman/Jumpman-PAL.XEX",
        "Jumpman",
        "Eric Carr",
        48,
        "pal",
        "ddd133deb32811ed28c66cd565089de12a216c4d",
      ],
      [
        "Jumpman/Jumpman.XEX",
        "Jumpman",
        "Eric Carr",
        48,
        "ntsc",
        "e1f54e39eab3d73cdc33a0ba772ee7f012e18c80",
      ],
    ],
  },
  {
    repo: "ilmenit/AdamIsMe",
    kind: "Games",
    entries: [
      [
        "build_atr/aim.atr",
        "Adam Is Me",
        "Adam Is Me team",
        64,
        "both",
        "d42f0e7a7dbae81c0aff2c43e13a9fc639d16047",
      ],
    ],
  },
  {
    repo: "EricCarrGH/AtariOnline",
    kind: "Demoscene",
    entries: [
      [
        "demos/nyd2015_disc1.atr",
        "New Year’s Disk 2015 · Side 1",
        "Atari scene compilation",
        64,
        "pal",
        "7e7d360f8b1f2db5a9e7d751660701c9d1467db8",
      ],
      [
        "demos/nyd2015_disc3.atr",
        "New Year’s Disk 2015 · Side 3",
        "Atari scene compilation",
        64,
        "pal",
        "a7621f2da3f0de0955117a56637d6ba33f9b1ea7",
      ],
    ],
  },
];
const memoryByProfile = [64, 128, 48, 320, 576, 1088];
const indexes = new Map();

async function getIndex(repo) {
  if (!indexes.has(repo)) {
    const request = fetch(
      "https://api.github.com/repos/" + repo + "/git/trees/HEAD?recursive=1",
    )
      .then(async (response) => {
        if (!response.ok)
          throw new Error("The publisher catalogue is unavailable.");
        return response.json();
      })
      .catch((error) => {
        indexes.delete(repo);
        throw error;
      });
    indexes.set(repo, request);
  }
  return indexes.get(repo);
}

export function createCatalogue(launch) {
  const list = el("catalogueList"),
    status = el("catalogueStatus");
  let serial = 0;
  async function browse(kind) {
    const request = ++serial;
    const memory = memoryByProfile[Number(el("memory").value)];
    const video = el("video").value;
    const matches = (entry) =>
      memory >= entry[3] && (entry[4] === "both" || entry[4] === video);
    list.replaceChildren();
    status.textContent = "Reading catalogue…";
    for (const button of el("catalogueKinds").children)
      button.setAttribute("aria-pressed", String(button.dataset.kind === kind));
    const groups = collections.filter(
      (group) => group.kind === kind && group.entries.some(matches),
    );
    const results = await Promise.allSettled(
      groups.map(async (group) => {
        const index = await getIndex(group.repo);
        return group.entries
          .filter(
            (entry) =>
              matches(entry) &&
              index.tree.some(
                (file) => file.path === entry[0] && file.sha === entry[5],
              ),
          )
          .map((entry) => ({ entry, repo: group.repo, revision: index.sha }));
      }),
    );
    if (request !== serial) return;
    for (const result of results) {
      if (result.status !== "fulfilled") continue;
      for (const { entry, repo, revision } of result.value) {
        const [path, name, author] = entry;
        const button = document.createElement("button");
        button.textContent = name + " · " + author;
        button.onclick = async () => {
          const selection = ++serial;
          status.textContent = "Loading " + name + "…";
          try {
            const url =
              "https://raw.githubusercontent.com/" +
              repo +
              "/" +
              revision +
              "/" +
              path;
            const response = await fetch(url);
            if (!response.ok) throw new Error();
            const blob = await response.blob();
            if (serial !== selection || !el("panel").open) return;
            await launch(new File([blob], path.split("/").pop()));
          } catch {
            if (serial === selection)
              status.textContent =
                "Download failed. Select the title to retry.";
          }
        };
        list.append(button);
      }
    }
    const failed = results.some((r) => r.status === "rejected");
    const profile =
      el("machine").selectedOptions[0].textContent +
      " · " +
      video.toUpperCase();
    status.textContent = failed
      ? "A catalogue source is unavailable. Select the category to retry."
      : list.childElementCount
        ? profile
        : "No verified " +
          kind.toLowerCase() +
          " releases for " +
          profile +
          ".";
  }
  for (const button of el("catalogueKinds").children)
    button.onclick = () => browse(button.dataset.kind);
  el("panel").addEventListener("close", () => {
    serial++;
  });
  return browse;
}

// The link can select a published commit, never an arbitrary download URL.
const builds = "https://raw.githubusercontent.com/hugo-lumsdon/beagle-3d/refs/heads/web-builds/";

async function download(path) {
  const response = await fetch(builds + path, { credentials: "omit", cache: "no-store" });
  if (!response.ok) throw new Error("Beagle 3D download failed. Reload to retry.");
  return response;
}

export async function beagleLaunch(search) {
  const params = new URLSearchParams(search);
  if (params.get("game") !== "beagle-3d") return null;
  const video = params.get("video") === "ntsc" ? "ntsc" : "pal";
  const name = "beagle-3d-" + video.toUpperCase() + ".xex";
  // Resolve once so a merge during startup cannot mix files from two builds.
  let version = params.get("version");
  if (version === null) {
    // Bypass stale CDN copies of the only mutable file.
    const latest = await download("latest?t=" + Date.now());
    version = (await latest.text()).trim();
  }
  if (!/^[0-9a-f]{40}$/.test(version)) throw new Error("Invalid Beagle 3D version.");
  const [sums, data] = await Promise.all([
    download(version + "/SHA256SUMS").then(response => response.text()),
    download(version + "/" + name).then(response => response.arrayBuffer()),
  ]);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  const hash = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  if (!sums.split(/\r?\n/).includes(hash + "  " + name))
    throw new Error("Beagle 3D checksum mismatch. Boot cancelled.");
  return { video, file: new File([data], name) };
}

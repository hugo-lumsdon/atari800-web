// A shared link may select a known release, never an arbitrary download URL.
const release = "https://raw.githubusercontent.com/hugo-lumsdon/beagle-3d/a9d38904e3300af4f948f66d94c30f3f1709c997/release/";
const hashes = {
  pal: "d7367a1a49e4860a406cb8ec751f4ae7465be1b03e90bac265428b2e5f0d8fb3",
  ntsc: "e0c3d569d44f9dbef2320e700305694789f4a390aebce50ffb2251341d48ead2",
};

export async function beagleLaunch(search) {
  const params = new URLSearchParams(search);
  if (params.get("game") !== "beagle-3d") return null;
  const video = params.get("video") === "ntsc" ? "ntsc" : "pal";
  const name = "beagle-3d-" + video.toUpperCase() + ".xex";
  const response = await fetch(release + name, { credentials: "omit" });
  if (!response.ok) throw new Error("Beagle 3D download failed. Reload to retry.");
  const data = await response.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  const hash = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  if (hash !== hashes[video]) throw new Error("Beagle 3D checksum mismatch. Boot cancelled.");
  return { video, file: new File([data], name) };
}

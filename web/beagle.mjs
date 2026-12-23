// A shared link may select a known release, never an arbitrary download URL.
const release = "https://raw.githubusercontent.com/hugo-lumsdon/beagle-3d/bce177767c7a9dbf93fa9777b697ccc5e640be70/release/";
const hashes = {
  pal: "64c1752df78eb3364bc53bd6ee3c3564afa48b08fc59efad9d204a47d920c424",
  ntsc: "7269c32f61a9b1ed69b9890697d5e3a3acd47dec68c917f33c043063b4515270",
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

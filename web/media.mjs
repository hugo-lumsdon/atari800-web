// Cartridge types are the upstream Atari800 CAR format identifiers. Raw 16K
// and 40K images have multiple possible mappings, so require a CAR header for
// those rather than silently guessing and booting corrupted graphics.
const consoleTypes = new Set([4, 6, 7, 16, 19, 20, 71, 72, 73, 74, 159]);
const cartridgeSizes = {
  4: 32768,
  6: 16384,
  7: 40960,
  16: 16384,
  19: 8192,
  20: 4096,
  71: 65536,
  72: 131072,
  73: 262144,
  74: 524288,
  159: 40960,
};
const rawTypes = new Map([
  [4096, 20],
  [8192, 19],
  [32768, 4],
]);

export function identifyMedia(
  bytes,
  filename = "",
  size = bytes.length,
  machine = "xl",
) {
  if (
    bytes.length >= 16 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "CART"
  ) {
    const type = new DataView(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength,
    ).getUint32(4);
    if (!consoleTypes.has(type))
      throw new Error("This cartridge is not an Atari 5200 CAR image.");
    if (size !== cartridgeSizes[type] + 16)
      throw new Error("The 5200 cartridge size does not match its CAR header.");
    return { type: 3, machine: "5200", cartType: type, header: true };
  }
  if (
    /\.a52$/i.test(filename) ||
    (machine === "5200" && /\.(bin|rom)$/i.test(filename))
  ) {
    const cartType = rawTypes.get(size);
    if (!cartType)
      throw new Error(
        "This raw 5200 image needs a CAR header to specify its cartridge mapping. Use a .car image.",
      );
    return { type: 3, machine: "5200", cartType, header: false };
  }
  if (bytes.length >= 16 && bytes[0] === 0x96 && bytes[1] === 0x02)
    return { type: 1 };
  if (bytes.length >= 6 && bytes[0] === 255 && bytes[1] === 255)
    return { type: 2 };
  throw new Error(
    "Choose an Atari executable, ATR disk, or 5200 cartridge (.car/.a52).",
  );
}

export function cartridgeBytes(bytes, descriptor) {
  if (descriptor.header) {
    const expected = new DataView(
      bytes.buffer,
      bytes.byteOffset,
      bytes.byteLength,
    ).getUint32(8);
    const actual = bytes
      .subarray(16)
      .reduce((sum, byte) => (sum + byte) >>> 0, 0);
    if (expected && expected !== actual)
      throw new Error("The cartridge checksum does not match its data.");
    return bytes;
  }
  const result = new Uint8Array(bytes.length + 16);
  result.set([67, 65, 82, 84]);
  const header = new DataView(result.buffer);
  header.setUint32(4, descriptor.cartType);
  header.setUint32(
    8,
    bytes.reduce((sum, byte) => (sum + byte) >>> 0, 0),
  );
  result.set(bytes, 16);
  return result;
}

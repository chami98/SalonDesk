// Receipts are printed as pictures: cheap thermal printers have no Sinhala or
// Tamil characters of their own.

/** Packs RGBA pixels into ESC/POS raster commands (GS v 0), in slices small printers can hold. */
export function rasterize(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const rowBytes = Math.ceil(width / 8);
  const out: number[] = [0x1b, 0x40]; // reset
  for (let top = 0; top < height; top += 128) {
    const rows = Math.min(128, height - top);
    out.push(0x1d, 0x76, 0x30, 0, rowBytes & 0xff, rowBytes >> 8, rows & 0xff, rows >> 8);
    for (let y = top; y < top + rows; y++) {
      for (let b = 0; b < rowBytes; b++) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = b * 8 + bit;
          if (x >= width) continue;
          const i = (y * width + x) * 4;
          const alpha = rgba[i + 3]! / 255;
          const light = (0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!) * alpha + 255 * (1 - alpha);
          if (light < 160) byte |= 0x80 >> bit;
        }
        out.push(byte);
      }
    }
  }
  out.push(0x1b, 0x64, 4, 0x1d, 0x56, 1); // feed, partial cut
  return new Uint8Array(out);
}

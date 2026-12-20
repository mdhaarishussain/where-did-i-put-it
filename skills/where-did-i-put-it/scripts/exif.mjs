// Remove metadata (EXIF, including GPS coordinates) from photos before they are stored.
// A photo of where the gold is kept should not also carry the home's exact location.
// Only metadata is dropped; the image data is copied byte for byte.

export function stripMetadata(buf, ext = '') {
  const e = ext.toLowerCase();
  if (e === '.png' || isPng(buf)) return stripPngMetadata(buf);
  if (e === '.jpg' || e === '.jpeg' || isJpeg(buf)) return stripJpegMetadata(buf);
  return buf; // WebP/HEIC/GIF: kept as sent (Telegram and WhatsApp send photos as JPEG)
}

const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8;
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const isPng = (b) => b.length > 8 && b.subarray(0, 8).equals(PNG_SIG);

// JPEG: drop APP1..APP15 (EXIF, XMP, ICC-free extras) and COM segments; keep APP0 (JFIF) and image data.
export function stripJpegMetadata(buf) {
  if (!isJpeg(buf)) return buf;
  const out = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return buf; // unexpected layout: leave the file as it was
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i += 1; // padding
      continue;
    }
    if (marker === 0xda) {
      out.push(buf.subarray(i)); // start of scan: the rest is image data
      return Buffer.concat(out);
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(buf.subarray(i, i + 2));
      i += 2;
      continue;
    }
    const len = buf.readUInt16BE(i + 2);
    const end = i + 2 + len;
    if (len < 2 || end > buf.length) return buf;
    const isMetadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadata) out.push(buf.subarray(i, end));
    i = end;
  }
  return buf;
}

// PNG: drop eXIf and text chunks (tEXt, zTXt, iTXt), which can hold location and device data.
export function stripPngMetadata(buf) {
  if (!isPng(buf)) return buf;
  const drop = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);
  const out = [PNG_SIG];
  let i = 8;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + len;
    if (end > buf.length) return buf;
    if (!drop.has(type)) out.push(buf.subarray(i, end));
    i = end;
    if (type === 'IEND') break;
  }
  return Buffer.concat(out);
}

export function hasExif(buf) {
  return buf.includes(Buffer.from('Exif\0\0')) || buf.includes(Buffer.from('eXIf'));
}

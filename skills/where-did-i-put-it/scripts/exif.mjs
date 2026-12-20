// Remove metadata (EXIF, including GPS coordinates) from a JPEG before it is stored.
// A photo of where the gold is kept should not also carry the home's exact location.
// Keeps the image data untouched: it drops APP1..APP15 and COM segments, keeps APP0 (JFIF)
// and everything the decoder needs.

export function stripJpegMetadata(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return buf; // not a JPEG
  const out = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return buf; // unexpected layout: leave the file as it was
    const marker = buf[i + 1];
    if (marker === 0xda) {
      // Start of scan: the rest is image data.
      out.push(buf.subarray(i));
      return Buffer.concat(out);
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(buf.subarray(i, i + 2));
      i += 2;
      continue;
    }
    const len = buf.readUInt16BE(i + 2);
    const end = i + 2 + len;
    if (end > buf.length) return buf;
    const isMetadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadata) out.push(buf.subarray(i, end));
    i = end;
  }
  return buf;
}

export function hasExif(buf) {
  return buf.includes(Buffer.from('Exif\0\0'));
}

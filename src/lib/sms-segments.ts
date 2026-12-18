// How many SMS parts a message costs. Sinhala and Tamil are sent as UCS-2.
const BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const EXTENDED = "\f^{}\\[~]|€"; // two characters each

export function smsSegments(text: string): { unicode: boolean; length: number; segments: number } {
  let length = 0;
  let unicode = false;
  for (const ch of text) {
    if (BASIC.includes(ch)) length += 1;
    else if (EXTENDED.includes(ch)) length += 2;
    else {
      unicode = true;
      break;
    }
  }
  if (unicode) length = text.length; // UTF-16 code units
  const [single, part] = unicode ? [70, 67] : [160, 153];
  return { unicode, length, segments: length <= single ? (length ? 1 : 0) : Math.ceil(length / part) };
}

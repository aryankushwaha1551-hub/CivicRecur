const MASK = '[redacted]';
const directIdentifiers = [
  /[\p{L}\p{M}\p{N}._%+-]+@[\p{L}\p{M}\p{N}.-]+\.[\p{L}\p{M}]{2,}/giu,
  /\b[A-Z]{5}[0-9]{4}[A-Z]\b/giu,
  /(?<!\p{Nd})\p{Nd}{4}[\s-]?\p{Nd}{4}[\s-]?\p{Nd}{4}(?!\p{Nd})/gu,
  /(?<!\p{Nd})(?:\+?[\d०-९]{1,3}[\s().-]*)?(?:[\d०-९][\s().-]*){9}[\d०-९](?!\p{Nd})/gu,
  /(?<!\p{Nd})\p{Nd}{6,}(?!\p{Nd})/gu
];
// Marked personal details are removed conservatively through the next delimiter.
// Unlabelled names or unusual addresses can survive. Imports stay in tab memory.
const markedDetails = [
  /(?:\b(?:my name is|i am called|my address is|(?:full name|name|address|contact person)\s*[:=])|(?:मेरा नाम|मेरा पता|नाम\s*[:=]|पता\s*[:=]))\s*[^,;.!?\n।]+/giu,
  /(?:\b(?:house|flat|plot)\s*(?:no\.?|number|#)?\s*[\d०-९]|(?:मकान|फ्लैट|प्लॉट)\s*(?:संख्या|नंबर|नं\.?)?\s*[\d०-९])[^,;.!?\n।]*/giu,
  /\b\d{1,5}\s+(?:[\p{L}\p{M}]+\s+){1,4}(?:street|avenue|lane|road)\b/giu
];
const residualMarker = /@|(?:\b(?:aadhaar|aadhar|mobile|phone|email|pan card|address|contact number)|आधार|मोबाइल|फोन|ईमेल|पता)\s*[:=\-]?\s*(?!\[redacted\])[\p{L}\p{M}\p{N}]{2,}/iu;

export function redactText(input: string, knownPrivateValues: string[] = []): { text: string; replacements: number; suspicious: boolean } {
  let replacements = 0;
  let text = input.normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, '').trim();
  for (const value of knownPrivateValues) {
    const escaped = value.replace(/[.*+?^\x24{}()|[\]\\]/gu, '\\$&');
    const literal = new RegExp('(?<![\\p{L}\\p{M}\\p{N}])' + escaped + '(?![\\p{L}\\p{M}\\p{N}])', 'giu');
    text = text.replace(literal, () => { replacements++; return MASK; });
  }
  for (const pattern of [...directIdentifiers, ...markedDetails]) {
    text = text.replace(pattern, () => { replacements++; return MASK; });
  }
  return { text, replacements, suspicious: residualMarker.test(text) };
}
export function meaningfulText(text: string): boolean {
  return /\p{L}/u.test(text.replaceAll(MASK, ''));
}

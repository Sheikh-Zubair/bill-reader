const REDACTED = '[redacted]';

const PATTERNS: RegExp[] = [
  // CNIC 12345-1234567-1
  /\b\d{5}-\d{7}-\d\b/g,
  // Pakistani mobile numbers
  /\b(?:\+92|0)3\d{2}[- ]?\d{7}\b/g,
  // Labelled identifiers: "Reference No: 12 34567 1234567 U", "Consumer ID 1234567", "Meter No: S-1812742"
  /\b(?:reference|ref|consumer|customer|account|acct|meter|contract|invoice)\s*(?:no\.?|number|id|#)\s*[:#-]?\s*[A-Z]{0,2}-?\d[\dA-Z -]{4,}\d(?: ?[A-Z]\b)?/gi,
  // Any 9+ digit run (identifiers; bill amounts and readings are far shorter)
  /\b\d{9,}\b/g,
];

export type PiiResult = { text: string; redactions: number };

/** Removes personal identifiers from text that leaves the backend. */
export function redactPii(text: string): PiiResult {
  let redactions = 0;
  let out = text;
  for (const pattern of PATTERNS) {
    out = out.replace(pattern, () => {
      redactions++;
      return REDACTED;
    });
  }
  return { text: out, redactions };
}

/**
 * Sinhala & English Unicode Sanitizer & Text Engine
 * Preserves Sinhala Unicode characters, diacritics, virama (hal kirima),
 * Zero-Width Joiners (ZWJ) for ligatures/bandi akuru, and English text.
 */

// Sinhala Unicode Block: U+0D80 to U+0DFF
const SINHALA_REGEX = /[\u0D80-\u0DFF]/;
const ENGLISH_REGEX = /[A-Za-z]/;

// Safe control characters allowed: \t (0x09), \n (0x0A), \r (0x0D)
// Disallowed: 0x00-0x08, 0x0B, 0x0C, 0x0E-0x1F, 0x7F
const CONTROL_CHAR_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

function sanitizeUnicodeText(text) {
  if (text === null || text === undefined) return '';
  const str = String(text);

  // Strip harmful control characters while preserving ZWJ (\u200D), ZWNJ (\u200C), newlines, and tabs
  const stripped = str.replace(CONTROL_CHAR_REGEX, '');

  // Normalize Unicode to NFC (Canonical Decomposition followed by Canonical Composition)
  // This correctly unifies Sinhala consonant + dependent vowel sign sequences.
  return stripped.normalize('NFC');
}

function detectLanguage(text) {
  if (!text || typeof text !== 'string') return 'en';

  const hasSinhala = SINHALA_REGEX.test(text);
  const hasEnglish = ENGLISH_REGEX.test(text);

  if (hasSinhala && hasEnglish) return 'mixed';
  if (hasSinhala) return 'si';
  return 'en';
}

function truncateUnicode(text, maxGraphemes) {
  if (!text) return '';
  const sanitized = sanitizeUnicodeText(text);

  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const segments = Array.from(segmenter.segment(sanitized));
    if (segments.length <= maxGraphemes) {
      return sanitized;
    }
    return segments.slice(0, maxGraphemes).map(s => s.segment).join('') + '...';
  }

  // Fallback if Intl.Segmenter is unavailable
  const chars = Array.from(sanitized);
  if (chars.length <= maxGraphemes) return sanitized;
  return chars.slice(0, maxGraphemes).join('') + '...';
}

module.exports = {
  SINHALA_REGEX,
  ENGLISH_REGEX,
  sanitizeUnicodeText,
  detectLanguage,
  truncateUnicode
};

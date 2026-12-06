/**
 * Bluetooth Heart Rate Measurement (UUID 0x2A37).
 * Flag bit 0 selects the heart-rate field width: 0 = uint8, 1 = uint16 LE.
 * Later flag bits (energy expended, RR intervals) only move the offset; the
 * rate itself is always the first value after the flags.
 */
export function parseHeartRate(bytes: Uint8Array): number | null {
  if (bytes.length < 2) return null;
  const flags = bytes[0] ?? 0;
  const wide = (flags & 0x01) !== 0;
  if (wide) {
    if (bytes.length < 3) return null;
    const bpm = (bytes[1] ?? 0) | ((bytes[2] ?? 0) << 8);
    return bpm > 0 ? bpm : null;
  }
  const bpm = bytes[1] ?? 0;
  return bpm > 0 ? bpm : null;
}

// A fresh upper-case UUID in ProPresenter's shape, { string: "XXXXXXXX-XXXX-…" }.

export function newUuid() {
  if (globalThis.crypto?.randomUUID) return { string: crypto.randomUUID().toUpperCase() };
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 1
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  return { string: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` };
}

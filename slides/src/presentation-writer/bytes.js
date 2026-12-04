// Bytes given as a Uint8Array or an ArrayBuffer, as a Uint8Array.

export function asBytes(bytes) {
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}

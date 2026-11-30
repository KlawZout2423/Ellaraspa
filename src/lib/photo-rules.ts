/** Safe, shared rules for photos the owner uploads from their phone. */
export const PHOTO_TYPES: Readonly<Record<string, string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Browsers submit a zero-byte File for a cleared input; that is not a chosen photo. */
export function isChosenPhotoFile(value: unknown): value is File {
  return (
    typeof value === "object" &&
    value !== null &&
    "size" in value &&
    typeof value.size === "number" &&
    value.size > 0 &&
    "arrayBuffer" in value &&
    typeof value.arrayBuffer === "function"
  );
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return bytes.length >= signature.length && signature.every((byte, i) => bytes[i] === byte);
}

/** Uses the file's own bytes, not just the browser's declared MIME type. */
export function photoExtension(bytes: Uint8Array, declaredType: string): string {
  const expected = PHOTO_TYPES[declaredType];
  if (!expected) return "";
  if (expected === "jpg" && startsWith(bytes, [0xff, 0xd8, 0xff])) return expected;
  if (expected === "png" && startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return expected;
  if (
    expected === "webp" &&
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes.subarray(8, 12), [0x57, 0x45, 0x42, 0x50])
  ) {
    return expected;
  }
  return "";
}

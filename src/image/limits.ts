import { ImageError } from "../image-error";

const maxOriginalMiB = 48;
export const maxOriginalBytes = maxOriginalMiB * 1024 * 1024;
export const maxOriginalPixels = 64_000_000;
export const maxOutputPixels = 24_000_000;
export const maxSourceDimension = 8192;

export function isAllowedOriginalSize(size: number | undefined): size is number {
  return size !== undefined && Number.isSafeInteger(size) &&
    size >= 0 && size <= maxOriginalBytes;
}

export function originalSizeError(): ImageError {
  return new ImageError("too-large", `The original exceeds ${maxOriginalMiB} MiB`);
}

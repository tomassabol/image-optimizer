import { assetPathPrefix } from "../delivery-policy";
import { ImageError } from "../image-error";

export function assetKeyFromPath(path: string): string {
  if (!path.startsWith(assetPathPrefix)) {
    throw new ImageError("not-found", "Image not found");
  }

  let segments: string[];
  try {
    segments = path.slice(1).split("/").map(decodeURIComponent);
  } catch {
    throw new ImageError("invalid-request", "Invalid asset path");
  }

  const invalidSegment = segments.some((segment) =>
    !segment || segment === "." || segment === ".." ||
    /[/\\\u0000-\u001f\u007f]/.test(segment),
  );
  if (invalidSegment) {
    throw new ImageError("invalid-request", "Invalid asset path");
  }

  const key = segments.join("/");
  if (Buffer.byteLength(key) > 1024) {
    throw new ImageError("invalid-request", "Asset path is too long");
  }

  return key;
}

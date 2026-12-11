import type { LambdaFunctionURLResult } from "aws-lambda";
import { browserCacheSeconds, edgeCacheSeconds, imageMethods } from "../delivery-policy";
import { ImageError, type ImageErrorCode } from "../image-error";

// A buffered Function URL response must fit the 6 MiB limit after base64 and JSON encoding.
const maxOutputMiB = 4;
const maxOutputBytes = maxOutputMiB * 1024 * 1024;
const imageCacheControl = `public, max-age=${browserCacheSeconds}, s-maxage=${edgeCacheSeconds}`;

const errorStatuses: Record<ImageErrorCode, number> = {
  "invalid-request": 400,
  "method-not-allowed": 405,
  "not-found": 404,
  "too-large": 413,
  "unsupported-image": 415,
  "storage-unavailable": 502,
};

export async function imageResponse(image: Blob, includeBody: boolean) {
  if (image.size > maxOutputBytes) {
    throw new ImageError("too-large", `The result exceeds ${maxOutputMiB} MiB`);
  }

  const body = includeBody ? Buffer.from(await image.arrayBuffer()).toString("base64") : "";
  return {
    statusCode: 200,
    headers: {
      "content-type": image.type,
      "content-length": String(image.size),
      "cache-control": imageCacheControl,
      "x-content-type-options": "nosniff",
    },
    body,
    isBase64Encoded: includeBody,
  } satisfies LambdaFunctionURLResult;
}

export function errorResponse(error: unknown, includeBody: boolean) {
  const expected = error instanceof ImageError;
  const statusCode = expected ? errorStatuses[error.code] : 500;
  const message = expected ? error.message : "Image optimization failed";

  return {
    statusCode,
    headers: {
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
      ...(expected && error.code === "method-not-allowed" ? { allow: imageMethods.join(", ") } : {}),
    },
    body: includeBody ? message : "",
    isBase64Encoded: false,
  } satisfies LambdaFunctionURLResult;
}

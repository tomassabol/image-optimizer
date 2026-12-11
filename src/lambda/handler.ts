import type { LambdaFunctionURLEventWithIAMAuthorizer } from "aws-lambda";
import { imageMethods } from "../delivery-policy";
import { ImageError } from "../image-error";
import { transformImage } from "../image/transform";
import { assetKeyFromPath } from "./asset-key";
import { parseTransformQuery } from "./options-schema";
import { errorResponse, imageResponse } from "./response";

export function createHandler(readOriginal: (key: string) => Promise<Uint8Array>) {
  return async function handle(event: LambdaFunctionURLEventWithIAMAuthorizer) {
    const { method } = event.requestContext.http;
    const includeBody = method !== "HEAD";

    try {
      if (!imageMethods.includes(method)) {
        throw new ImageError("method-not-allowed", `Only ${imageMethods.join(" and ")} are supported`);
      }

      const key = assetKeyFromPath(event.rawPath);
      const options = parseTransformQuery(event.rawQueryString);
      const original = await readOriginal(key);
      const image = await transformImage(original, options);

      return await imageResponse(image, includeBody);
    } catch (error) {
      const response = errorResponse(error, includeBody);
      if (response.statusCode >= 500) {
        const detail = error instanceof Error ? error : undefined;
        console.error("Image optimization failed", {
          requestId: event.requestContext.requestId,
          statusCode: response.statusCode,
          error: error instanceof ImageError ? error.code : detail?.name ?? "UnknownError",
          cause: detail?.cause instanceof Error ? detail.cause.name : undefined,
        });
      }
      return response;
    }
  };
}

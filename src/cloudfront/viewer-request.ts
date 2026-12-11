import type { CloudFrontFunctionsEvent, CloudFrontFunctionsQuerystring } from "aws-lambda";
import { assetPathPrefix } from "../delivery-policy";
import { transformParameters, type TransformQuery } from "../transform-query";
import { canonicalQuery } from "./canonical-query";

// CloudFront accepts an ordered query string when a viewer function returns a request.
type ViewerRequest = Pick<CloudFrontFunctionsEvent["request"], "uri"> & {
  querystring: CloudFrontFunctionsQuerystring | string;
};

const invalid = { statusCode: 400, statusDescription: "Invalid image options" };

export function handleViewerRequest(event: { request: ViewerRequest }) {
  const request = event.request;
  if (!request.uri.startsWith(assetPathPrefix) || request.uri === assetPathPrefix) {
    return { statusCode: 404, statusDescription: "Not Found" };
  }

  const query = request.querystring;
  if (typeof query === "string") return invalid;

  const options: TransformQuery = {};
  for (let index = 0; index < transformParameters.length; index++) {
    const name = transformParameters[index];
    const field = query[name];
    if (!field) continue;
    if (field.multiValue && field.multiValue.length > 1) return invalid;
    try {
      options[name] = decodeURIComponent(field.value);
    } catch (_error) {
      return invalid;
    }
  }

  const canonical = canonicalQuery(options);
  if (canonical === undefined) return invalid;
  request.querystring = canonical;
  return request;
}

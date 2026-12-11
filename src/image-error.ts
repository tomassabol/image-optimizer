export type ImageErrorCode =
  | "invalid-request"
  | "method-not-allowed"
  | "not-found"
  | "too-large"
  | "unsupported-image"
  | "storage-unavailable";

export class ImageError extends Error {
  constructor(readonly code: ImageErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

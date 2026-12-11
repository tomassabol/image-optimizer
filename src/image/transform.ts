import { ImageError } from "../image-error";
import { outputFormats, type OutputFormat, type TransformOptions } from "../options";
import { fitDimensions } from "./fit-dimensions";
import {
  isAllowedOriginalSize,
  maxOriginalPixels,
  maxOutputPixels,
  maxSourceDimension,
  originalSizeError,
} from "./limits";

async function readSourceMetadata(image: Bun.Image) {
  const { format, width, height } = await image.metadata();
  const supportedFormat = outputFormats.find((supported) => supported === format);

  if (supportedFormat === undefined) {
    throw new ImageError("unsupported-image", "The original must be JPEG, PNG, or WebP");
  }
  if (
    width > maxSourceDimension ||
    height > maxSourceDimension ||
    width * height > maxOriginalPixels
  ) {
    throw new ImageError("too-large", "The original exceeds the supported image dimensions");
  }

  return { format: supportedFormat, width, height };
}

function encodeImage(image: Bun.Image, format: OutputFormat, quality: number): Promise<Blob> {
  switch (format) {
    case "jpeg":
      return image.jpeg({ quality }).blob();
    case "png":
      return image.png().blob();
    case "webp":
      return image.webp({ quality }).blob();
  }
}

export async function transformImage(source: Uint8Array, options: TransformOptions): Promise<Blob> {
  if (!isAllowedOriginalSize(source.byteLength)) {
    throw originalSizeError();
  }

  try {
    const image = new Bun.Image(source, { maxPixels: maxOriginalPixels, autoOrient: true });
    const original = await readSourceMetadata(image);
    const target = fitDimensions(original, options);
    if (target.width * target.height > maxOutputPixels) {
      throw new ImageError("too-large", "The result has too many pixels");
    }
    const resized = image.resize(target.width, target.height);
    return await encodeImage(resized, options.format ?? original.format, options.quality);
  } catch (error) {
    if (error instanceof Error && "code" in error) {
      switch (error.code) {
        case "ERR_IMAGE_TOO_MANY_PIXELS":
          throw new ImageError("too-large", "The original or result has too many pixels");
        case "ERR_IMAGE_FORMAT_UNSUPPORTED":
        case "ERR_IMAGE_UNKNOWN_FORMAT":
        case "ERR_IMAGE_DECODE_FAILED":
          throw new ImageError("unsupported-image", "The original could not be decoded");
      }
    }
    throw error;
  }
}

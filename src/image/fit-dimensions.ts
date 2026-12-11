import type { TransformOptions } from "../options";

interface Dimensions {
  width: number;
  height: number;
}

export function fitDimensions(
  source: Dimensions,
  { width, height, fit }: Pick<TransformOptions, "width" | "height" | "fit">,
): Dimensions {
  if (
    fit === "max" &&
    width >= source.width &&
    (height === undefined || height >= source.height)
  ) {
    return {
      width: source.width,
      height: source.height,
    };
  }

  // Bun's "inside" fit can round the limiting axis down.
  if (height !== undefined && source.height * width > height * source.width) {
    return {
      width: Math.max(1, Math.round((source.width * height) / source.height)),
      height,
    };
  }

  return {
    width,
    height: Math.max(1, Math.round((source.height * width) / source.width)),
  };
}

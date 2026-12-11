export const fitModes = ["max", "contain"] as const;
export const outputFormats = ["jpeg", "png", "webp"] as const;

export type OutputFormat = (typeof outputFormats)[number];

export interface TransformOptions {
  width: number;
  height?: number;
  fit: (typeof fitModes)[number];
  format?: OutputFormat;
  quality: number;
}

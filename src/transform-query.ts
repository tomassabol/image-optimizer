import { fitModes, outputFormats } from "./options";

export const maxDimension = 4096;

export type TransformQueryRule =
  | { kind: "dimension"; required?: boolean; defaultValue?: never }
  | { kind: "choice"; values: readonly string[]; required?: never; defaultValue?: string };

export const transformQueryFields = {
  w: { kind: "dimension", required: true },
  h: { kind: "dimension" },
  fit: { kind: "choice", values: fitModes, defaultValue: "max" },
  format: { kind: "choice", values: outputFormats },
  q: { kind: "choice", values: ["65", "80", "90"], defaultValue: "80" },
} as const satisfies Record<string, TransformQueryRule>;

export type TransformParameter = keyof typeof transformQueryFields;
export type TransformQuery = Partial<Record<TransformParameter, string>>;
export const transformParameters = Object.keys(transformQueryFields) as TransformParameter[];

export function acceptsQueryValue(rule: TransformQueryRule, value: string): boolean {
  if (rule.kind === "choice") return rule.values.indexOf(value) !== -1;

  const dimension = Number(value);
  return /^[0-9]{1,10}$/.test(value) && dimension >= 1 && dimension <= maxDimension;
}

export function qualityForFormat(format: string | undefined, quality: string | undefined): string {
  const defaultQuality = transformQueryFields.q.defaultValue;
  return format === "png" || quality === undefined ? defaultQuality : quality;
}


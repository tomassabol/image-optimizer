import { z } from "zod";
import { ImageError } from "../image-error";
import { fitModes, outputFormats, type TransformOptions } from "../options";
import {
  acceptsQueryValue,
  maxDimension,
  qualityForFormat,
  transformParameters,
  transformQueryFields,
  type TransformQuery,
  type TransformQueryRule,
} from "../transform-query";

const disjunction = new Intl.ListFormat("en", { type: "disjunction" });

const imageOptions = z.object(Object.fromEntries(transformParameters.map((name) => {
  const rule: TransformQueryRule = transformQueryFields[name];
  const message = rule.kind === "dimension"
    ? `must be an integer from 1 to ${maxDimension}`
    : `must be ${disjunction.format(rule.values)}`;
  const field = z.string({ error: "is required" })
    .refine((value) => acceptsQueryValue(rule, value), message);
  return [name, rule.required ? field : field.optional()];
})));

export function parseTransformQuery(rawQuery: string): TransformOptions {
  const query = new URLSearchParams(rawQuery);
  const input: TransformQuery = {};

  for (const name of transformParameters) {
    const values = query.getAll(name);
    if (values.length > 1) throw new ImageError("invalid-request", `${name} may only appear once`);
    if (values.length === 1) input[name] = values[0];
  }

  const result = imageOptions.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ImageError("invalid-request", `${issue.path.join(".")} ${issue.message}`);
  }

  const { w, h, fit, format, q } = result.data;
  return {
    width: Number(w),
    height: h === undefined ? undefined : Number(h),
    fit: fitModes.find((mode) => mode === fit) ?? transformQueryFields.fit.defaultValue,
    format: outputFormats.find((codec) => codec === format),
    quality: Number(qualityForFormat(format, q)),
  };
}

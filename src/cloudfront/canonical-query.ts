import {
  acceptsQueryValue,
  qualityForFormat,
  transformParameters,
  transformQueryFields,
  type TransformQuery,
  type TransformQueryRule,
} from "../transform-query";

export function canonicalQuery(query: TransformQuery): string | undefined {
  const values: string[] = [];
  for (let index = 0; index < transformParameters.length; index++) {
    const name = transformParameters[index];
    const rule: TransformQueryRule = transformQueryFields[name];
    const value = query[name];
    if (value === undefined) {
      if (rule.required) return undefined;
      continue;
    }
    if (!acceptsQueryValue(rule, value)) return undefined;

    let normalized = value;
    if (rule.kind === "dimension") normalized = String(Number(value));
    if (name === "q") normalized = qualityForFormat(query.format, value);
    if (normalized !== rule.defaultValue) values.push(`${name}=${normalized}`);
  }
  return values.join("&");
}

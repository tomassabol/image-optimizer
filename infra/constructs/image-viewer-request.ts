import { Function as CloudFrontFunction, FunctionCode, FunctionRuntime } from "aws-cdk-lib/aws-cloudfront";
import { Construct } from "constructs";

export class ImageViewerRequest extends Construct {
  readonly function: CloudFrontFunction;

  constructor(scope: Construct, id: string, code: FunctionCode) {
    super(scope, id);

    this.function = new CloudFrontFunction(this, "Default", {
      code,
      runtime: FunctionRuntime.JS_2_0,
    });
  }

  static async buildCode(): Promise<FunctionCode> {
    const bundle = await Bun.build({
      entrypoints: [`${import.meta.dir}/../../src/cloudfront/viewer-entry.ts`],
      target: "browser",
      format: "iife",
      minify: { whitespace: true },
    });
    if (!bundle.success) throw new Error("Could not bundle the CloudFront function");

    // CloudFront invokes a top-level handler rather than a module export.
    const code = [
      "var bundledViewerHandler;",
      await bundle.outputs[0].text(),
      "function handler(event) { return bundledViewerHandler(event); }",
    ].join("\n");
    return FunctionCode.fromInline(code);
  }
}

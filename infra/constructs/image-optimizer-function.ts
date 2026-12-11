import { BunFunction } from "@beesolve/lambda-bun-runtime";
import { Duration } from "aws-cdk-lib";
import {
  FunctionUrlAuthType,
  InvokeMode,
  type IFunctionUrl,
} from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { BucketGrants, type IBucket } from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";
import { packageManager } from "../../package.json";
import { assetKeyPrefix } from "../../src/delivery-policy";
import { optimizerTimeoutSeconds, originalsBucketEnv } from "../../src/runtime-config";

export class ImageOptimizerFunction extends Construct {
  readonly functionUrl: IFunctionUrl;

  constructor(
    scope: Construct,
    id: string,
    { originals }: { readonly originals: IBucket }
  ) {
    super(scope, id);

    const runtimeAlias = /^bun@(\d+\.\d+\.\d+)$/.exec(packageManager)?.[1];
    if (!runtimeAlias) throw new Error("package.json must pin an exact Bun version");

    const logGroup = new LogGroup(this, "ImageLogs", {
      retention: RetentionDays.ONE_MONTH,
    });
    const handler = new BunFunction(this, "Default", {
      entrypoint: `${import.meta.dir}/../../src/handler.ts`,
      bunRuntime: { runtimeAlias },
      memorySize: 2048,
      timeout: Duration.seconds(optimizerTimeoutSeconds),
      environment: { [originalsBucketEnv]: originals.bucketName },
      logGroup,
    });

    BucketGrants.fromBucket(originals)
      .actionsOnObjectKeys(handler, `${assetKeyPrefix}*`, "s3:GetObject")
      .assertSuccess();

    this.functionUrl = handler.addFunctionUrl({
      authType: FunctionUrlAuthType.AWS_IAM,
      invokeMode: InvokeMode.BUFFERED,
    });
  }
}

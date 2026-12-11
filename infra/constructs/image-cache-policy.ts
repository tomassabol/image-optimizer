import { Duration } from "aws-cdk-lib";
import {
  CachePolicy,
  CacheQueryStringBehavior,
} from "aws-cdk-lib/aws-cloudfront";
import { Construct } from "constructs";
import { edgeCacheSeconds } from "../../src/delivery-policy";
import { transformParameters } from "../../src/transform-query";

export class ImageCachePolicy extends Construct {
  readonly policy: CachePolicy;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.policy = new CachePolicy(this, "Default", {
      minTtl: Duration.seconds(0),
      defaultTtl: Duration.seconds(edgeCacheSeconds),
      maxTtl: Duration.seconds(edgeCacheSeconds),
      queryStringBehavior: CacheQueryStringBehavior.allowList(
        ...transformParameters
      ),
    });
  }
}

import { ReferenceStrength } from "aws-cdk-lib";
import { CfnWebACL } from "aws-cdk-lib/aws-wafv2";
import { Construct } from "constructs";

const requestsPerIp = 1000;
const evaluationWindowSeconds = 300;

export class ImageWebAcl extends Construct {
  readonly arn: string;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    const webAcl = new CfnWebACL(this, "Default", {
      scope: "CLOUDFRONT",
      defaultAction: { allow: {} },
      visibilityConfig: {
        cloudWatchMetricsEnabled: true,
        metricName: "ImageOptimizerWebAcl",
        sampledRequestsEnabled: true,
      },
      rules: [{
        name: "ViewerIpRateLimit",
        priority: 0,
        action: { block: { customResponse: { responseCode: 429 } } },
        statement: {
          rateBasedStatement: {
            aggregateKeyType: "IP",
            evaluationWindowSec: evaluationWindowSeconds,
            limit: requestsPerIp,
          },
        },
        visibilityConfig: {
          cloudWatchMetricsEnabled: true,
          metricName: "ViewerIpRateLimit",
          sampledRequestsEnabled: true,
        },
      }],
    });

    // Let CloudFormation resolve the ARN across regions without CDK custom resources.
    webAcl.applyCrossStackReferenceStrength(ReferenceStrength.WEAK);
    this.arn = webAcl.attrArn;
  }
}

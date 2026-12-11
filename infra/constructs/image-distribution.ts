import { Duration } from "aws-cdk-lib";
import {
  AllowedMethods,
  Distribution,
  FunctionEventType,
  ViewerProtocolPolicy,
  type ICachePolicy,
  type IFunction,
} from "aws-cdk-lib/aws-cloudfront";
import { FunctionUrlOrigin } from "aws-cdk-lib/aws-cloudfront-origins";
import type { IFunctionUrl } from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";
import { imageMethods } from "../../src/delivery-policy";

const uncachedErrorStatuses = [400, 403, 404, 500, 502, 503, 504];

export class ImageDistribution extends Construct {
  readonly distribution: Distribution;

  constructor(
    scope: Construct,
    id: string,
    {
      functionUrl,
      cachePolicy,
      viewerRequest,
      webAclArn,
    }: {
      readonly functionUrl: IFunctionUrl;
      readonly cachePolicy: ICachePolicy;
      readonly viewerRequest: IFunction;
      readonly webAclArn: string;
    }
  ) {
    super(scope, id);

    const allowedMethods = AllowedMethods.ALLOW_GET_HEAD;
    if (
      allowedMethods.methods.length !== imageMethods.length ||
      !allowedMethods.methods.every((method) => imageMethods.includes(method))
    ) {
      throw new Error("CloudFront and Lambda must allow the same image methods");
    }

    this.distribution = new Distribution(this, "Default", {
      webAclId: webAclArn,
      defaultBehavior: {
        origin: FunctionUrlOrigin.withOriginAccessControl(functionUrl),
        allowedMethods,
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy,
        compress: false,
        functionAssociations: [
          {
            eventType: FunctionEventType.VIEWER_REQUEST,
            function: viewerRequest,
          },
        ],
      },
      errorResponses: uncachedErrorStatuses.map((httpStatus) => ({
        httpStatus,
        ttl: Duration.seconds(0),
      })),
    });
  }
}

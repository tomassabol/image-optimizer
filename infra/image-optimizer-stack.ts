import { CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import type { FunctionCode } from "aws-cdk-lib/aws-cloudfront";
import type { Construct } from "constructs";
import { ImageCachePolicy } from "./constructs/image-cache-policy";
import { ImageDistribution } from "./constructs/image-distribution";
import { ImageOptimizerFunction } from "./constructs/image-optimizer-function";
import { ImageViewerRequest } from "./constructs/image-viewer-request";
import { OriginalsBucket } from "./constructs/originals-bucket";

interface ImageOptimizerStackProps extends StackProps {
  readonly webAclArn: string;
}

export class ImageOptimizerStack extends Stack {
  static async create(scope: Construct, id: string, props: ImageOptimizerStackProps) {
    const viewerRequestCode = await ImageViewerRequest.buildCode();
    return new ImageOptimizerStack(scope, id, props, viewerRequestCode);
  }

  private constructor(
    scope: Construct,
    id: string,
    props: ImageOptimizerStackProps,
    viewerRequestCode: FunctionCode,
  ) {
    super(scope, id, props);

    // The wrappers' "Default" children preserve the deployed resources' logical IDs.
    const { bucket: originals } = new OriginalsBucket(this, "Originals");
    const imageFunction = new ImageOptimizerFunction(this, "ImageHandler", {
      originals,
    });
    const { function: viewerRequest } = new ImageViewerRequest(
      this,
      "NormalizeImageRequest",
      viewerRequestCode,
    );
    const { policy: cachePolicy } = new ImageCachePolicy(this, "ImageCache");
    const { distribution } = new ImageDistribution(this, "Images", {
      functionUrl: imageFunction.functionUrl,
      cachePolicy,
      viewerRequest,
      webAclArn: props.webAclArn,
    });

    new CfnOutput(this, "OriginalsBucket", { value: originals.bucketName });
    new CfnOutput(this, "DistributionId", {
      value: distribution.distributionId,
    });
    new CfnOutput(this, "ImageBaseUrl", {
      value: `https://${distribution.distributionDomainName}`,
    });
  }
}

import { Stack, type StackProps } from "aws-cdk-lib";
import type { Construct } from "constructs";
import { ImageWebAcl } from "./constructs/image-web-acl";

export class ImageOptimizerEdgeSecurityStack extends Stack {
  readonly webAclArn: string;

  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, props);

    const webAcl = new ImageWebAcl(this, "WebAcl");
    this.webAclArn = webAcl.arn;
  }
}

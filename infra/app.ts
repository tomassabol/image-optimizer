import { App } from "aws-cdk-lib";
import { ImageOptimizerEdgeSecurityStack } from "./image-optimizer-edge-security-stack";
import { ImageOptimizerStack } from "./image-optimizer-stack";

const app = new App();
const account = process.env.CDK_DEFAULT_ACCOUNT;
const edgeSecurity = new ImageOptimizerEdgeSecurityStack(app, "ImageOptimizerEdgeSecurity", {
  env: { account, region: "us-east-1" },
});

await ImageOptimizerStack.create(app, "ImageOptimizer", {
  env: { account, region: "eu-west-1" },
  webAclArn: edgeSecurity.webAclArn,
});

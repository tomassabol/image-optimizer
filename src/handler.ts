import { S3Client } from "@aws-sdk/client-s3";
import { createHandler } from "./lambda/handler";
import { originalsBucketEnv } from "./runtime-config";
import { createOriginalReader } from "./s3/read-original";

const bucket = process.env[originalsBucketEnv];
if (!bucket) throw new Error(`${originalsBucketEnv} must be set`);

const s3 = new S3Client({ maxAttempts: 1 });
export const handler = createHandler(createOriginalReader(s3, bucket));

# Image optimizer

CloudFront serves cached variants. On a cache miss, it uses Origin Access Control to invoke an IAM-authenticated Lambda Function URL. A Bun handler on a customer-managed runtime reads the original from a private S3 bucket and transforms it with `Bun.Image`. The Lambda and originals bucket are in `eu-west-1`.

## Architecture

![Image optimizer architecture showing AWS WAF and CloudFront at the edge, with Lambda and S3 in eu-west-1](docs/image-optimizer.png)

[Editable Excalidraw source](docs/image-optimizer.excalidraw)

## Request an image

```text
https://<distribution>.cloudfront.net/assets/photos/dog.jpg?w=417&fit=max&format=webp&q=80
```

Upload originals under the matching S3 key, such as `assets/photos/dog.jpg`. CDN URLs are public. The originals bucket and the Lambda origin require authorization.

| Parameter | Values and defaults |
| --- | --- |
| `w` | Required integer from 1 to 4096. Widths are never rounded to presets. |
| `h` | Optional integer from 1 to 4096. When supplied, both dimensions bound the result. |
| `fit` | `max` (default) maintains aspect ratio and prevents upscaling. `contain` maintains aspect ratio and permits upscaling. |
| `format` | `jpeg`, `png`, or `webp`. Defaults to the source format. |
| `q` | `65`, `80` (default), or `90` for JPEG and WebP. PNG ignores quality. |

For a width-only request, `fit=contain` returns the exact requested width. With `fit=max`, a smaller original stays smaller. Supplying `h` can produce a narrower result when the height is the limiting dimension.

The viewer-request function canonicalizes parameter order and defaults, rejects duplicates, and discards unknown parameters. The cache key uses the path and the five supported parameters. Images cache for a day in CloudFront and an hour in browsers. Use a new object key when replacing an original, or invalidate `/assets/photos/dog.jpg*` to clear its CloudFront variants.

The optimizer accepts JPEG, PNG, and WebP originals up to 48 MiB, 8,192 pixels per source axis, and 64 megapixels. Results are limited to 24 megapixels and 4 MiB to fit Lambda's buffered response after binary encoding.

## Viewer rate limit

The CloudFront distribution attaches an AWS WAF web ACL from the `ImageOptimizerEdgeSecurity` stack in `us-east-1`. The rate-based rule evaluates all viewer requests, including cache hits, and returns HTTP `429` when AWS WAF rate-limits a source IP. The starting threshold is approximately 1,000 requests per IP over a rolling five-minute window. AWS WAF publishes metrics and samples requests for the ACL and rule.

## Verify and deploy

Use the Bun version pinned in `package.json`, which also selects the stack's customer-managed runtime alias. Use Node.js 22 for the CDK CLI and an AWS profile with permission to deploy CDK resources and use the customer-managed runtime.

```sh
bun install --frozen-lockfile
bun run typecheck
bun test
bun run synth

# Bootstrap each stack's region once for the target account.
account=$(aws sts get-caller-identity --query Account --output text)
bunx cdk bootstrap "aws://$account/eu-west-1" "aws://$account/us-east-1"
bunx cdk deploy ImageOptimizerEdgeSecurity ImageOptimizer --outputs-file cdk.out/outputs.json
```

Use the `OriginalsBucket` and `ImageBaseUrl` stack outputs to smoke-test a deployment.

```sh
aws s3 cp ./dog.jpg "s3://<OriginalsBucket>/assets/photos/dog.jpg" --region eu-west-1
curl -fsS -D - -o /tmp/dog.webp 'https://<distribution>.cloudfront.net/assets/photos/dog.jpg?w=417&format=webp'
curl -fsS -D - -o /dev/null 'https://<distribution>.cloudfront.net/assets/photos/dog.jpg?format=webp&fit=max&w=417&q=80'
```

The second request should report a CloudFront cache hit when it reaches the same edge location. To check the CloudFront cache key, repeat with a different width and confirm it returns a distinct image.

## License

The project source code is licensed under the [MIT License](LICENSE). The diagram uses [AWS architecture icons](https://aws.amazon.com/architecture/icons/).

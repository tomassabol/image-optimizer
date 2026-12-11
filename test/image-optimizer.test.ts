import type { LambdaFunctionURLEventWithIAMAuthorizer } from "aws-lambda";
import { describe, expect, test } from "bun:test";
import { handleViewerRequest } from "../src/cloudfront/viewer-request";
import { createHandler } from "../src/lambda/handler";

const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNocGAAAAIEAMEAGaFdAAAAAElFTkSuQmCC",
  "base64",
);
const original = await new Bun.Image(pixel).resize(800, 400).png().bytes();
const route = "/assets/photos/dog.png";
const request = (
  rawQueryString: string,
  method = "GET",
  rawPath = route,
): LambdaFunctionURLEventWithIAMAuthorizer => ({
  version: "2.0",
  routeKey: "$default",
  rawPath,
  rawQueryString,
  headers: {},
  isBase64Encoded: false,
  requestContext: {
    accountId: "123456789012",
    apiId: "test",
    authorizer: {
      iam: {
        accessKey: "test-access-key",
        accountId: "123456789012",
        callerId: "test-caller",
        cognitoIdentity: null,
        principalOrgId: "",
        userArn: "arn:aws:iam::123456789012:role/test",
        userId: "test-user",
      },
    },
    domainName: "images.example.com",
    domainPrefix: "images",
    http: {
      method,
      path: rawPath,
      protocol: "HTTP/1.1",
      sourceIp: "192.0.2.1",
      userAgent: "Bun test",
    },
    requestId: "test-request",
    routeKey: "$default",
    stage: "$default",
    time: "01/Jan/2026:00:00:00 +0000",
    timeEpoch: 1767225600000,
  },
});
const serve = createHandler(async (key) => {
  expect(key).toBe("assets/photos/dog.png");
  return original;
});

describe("CloudFront viewer request", () => {
  test("normalizes equivalent URLs into one cache key", () => {
    const input = {
      uri: route,
      querystring: {
        q: { value: "80" },
        fit: { value: "max" },
        utm_source: { value: "email" },
        w: { value: "00417" },
      },
    };
    expect(handleViewerRequest({ request: input })).toEqual({
      uri: route,
      querystring: "w=417",
    });
  });

  test("includes all five options when they change the transform", () => {
    const input = {
      uri: route,
      querystring: {
        q: { value: "65" },
        format: { value: "webp" },
        fit: { value: "contain" },
        w: { value: "417" },
        h: { value: "213" },
      },
    };
    expect(handleViewerRequest({ request: input })).toEqual({
      uri: route,
      querystring: "w=417&h=213&fit=contain&format=webp&q=65",
    });
  });

  test("rejects repeated transform parameters before cache lookup", () => {
    const input = {
      uri: route,
      querystring: {
        w: { value: "417", multiValue: [{ value: "417" }, { value: "400" }] },
      },
    };
    expect(handleViewerRequest({ request: input })).toHaveProperty("statusCode", 400);
  });

  test("uses one cache key and one PNG representation regardless of quality", async () => {
    const result = handleViewerRequest({
      request: {
        uri: route,
        querystring: {
          w: { value: "00417" },
          format: { value: "png" },
          q: { value: "90" },
        },
      },
    });
    expect(result).toHaveProperty("querystring", "w=417&format=png");
    const defaultQuality = await serve(request("w=417&format=png"));
    const explicitQuality = await serve(request("w=00417&format=png&q=90"));
    expect(defaultQuality.statusCode).toBe(200);
    expect(defaultQuality.headers["content-type"]).toBe("image/png");
    expect(explicitQuality).toEqual(defaultQuality);
  });

  test("rejects invalid dimensions at the edge and at the origin", async () => {
    const reject = createHandler(async () => { throw new Error("Unexpected S3 read"); });
    for (const value of ["", "0", "4097", "417.0", "4e2", "0x100", " 417"]) {
      expect(handleViewerRequest({
        request: { uri: route, querystring: { w: { value } } },
      })).toHaveProperty("statusCode", 400);
      const result = await reject(request(`w=${encodeURIComponent(value)}`));
      expect(result).toMatchObject({
        statusCode: 400,
        body: "w must be an integer from 1 to 4096",
      });
    }
  });
});

describe("Bun Function URL handler", () => {
  test("returns an exact width and a valid binary WebP response", async () => {
    const result = await serve(request("w=417&format=webp&q=90"));
    expect(result.statusCode).toBe(200);
    expect(result.isBase64Encoded).toBe(true);
    expect(result.headers["content-type"]).toBe("image/webp");
    const image = new Bun.Image(Buffer.from(result.body, "base64"));
    expect(await image.metadata()).toMatchObject({ format: "webp", width: 417 });
  });

  test("bounds both dimensions and preserves the source format by default", async () => {
    const result = await serve(request("w=417&h=100"));
    expect(result.statusCode).toBe(200);
    const image = new Bun.Image(Buffer.from(result.body, "base64"));
    expect(await image.metadata()).toMatchObject({ format: "png", width: 200, height: 100 });
  });

  test("keeps the exact width when width is the limiting axis of the box", async () => {
    const result = await serve(request("w=417&h=209"));
    const image = new Bun.Image(Buffer.from(result.body, "base64"));
    expect(await image.metadata()).toMatchObject({ width: 417, height: 209 });
  });

  test("fits the box after applying JPEG EXIF orientation", async () => {
    const jpeg = await new Bun.Image(original).jpeg().buffer();
    const exif = Buffer.from("ffe1002245786966000049492a0008000000010012010300010000000600000000000000", "hex");
    const rotated = Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]);
    const result = await createHandler(async () => rotated)(request("w=417&h=600"));
    const image = new Bun.Image(Buffer.from(result.body, "base64"));
    expect(await image.metadata()).toMatchObject({ format: "jpeg", width: 300, height: 600 });
  });

  test("scales up only when requested", async () => {
    const max = await serve(request("w=901"));
    const contain = await serve(request("w=901&fit=contain"));
    expect(await new Bun.Image(Buffer.from(max.body, "base64")).metadata()).toHaveProperty("width", 800);
    expect(await new Bun.Image(Buffer.from(contain.body, "base64")).metadata()).toHaveProperty("width", 901);
  });

  test("returns the corresponding representation headers for HEAD", async () => {
    const get = await serve(request("w=417"));
    const head = await serve(request("w=417", "HEAD"));
    expect(head.statusCode).toBe(200);
    expect(head.headers).toEqual(get.headers);
    expect(head.body).toBe("");
  });

  test("caps output pixels independently of the larger input limit", async () => {
    const portrait = await new Bun.Image(pixel).resize(256, 512).png().bytes();
    const result = await createHandler(async () => portrait)(request("w=4096&fit=contain"));
    expect(result).toMatchObject({
      statusCode: 413,
      body: "The result has too many pixels",
    });
  });

  test("rejects invalid input without reading S3", async () => {
    const noRead = createHandler(async () => { throw new Error("Unexpected S3 read"); });
    for (const invalid of ["w=0", "w=4097", "w=417&w=417", "w=417&fit=cover", "w=417&format=avif", "w=417&q=75"]) {
      expect((await noRead(request(invalid))).statusCode).toBe(400);
    }
    expect((await noRead(request("w=417", "GET", "/assets/%2e%2e/key.png"))).statusCode).toBe(400);
    expect(await noRead(request("w=417", "GET", "/assets/bad%zz.png"))).toMatchObject({
      statusCode: 400,
      body: "Invalid asset path",
    });
  });

  test("marks unreadable originals as uncacheable", async () => {
    const corrupt = createHandler(async () => new Uint8Array([0, 1, 2]));
    const result = await corrupt(request("w=417"));
    expect(result.statusCode).toBe(415);
    expect(result.headers["cache-control"]).toBe("no-store");
  });
});

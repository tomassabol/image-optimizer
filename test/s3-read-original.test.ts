import { S3Client } from "@aws-sdk/client-s3";
import { describe, expect, mock, test } from "bun:test";
import { Readable } from "node:stream";
import { maxOriginalBytes } from "../src/image/limits";
import { createOriginalReader } from "../src/s3/read-original";

function readerForResponse(statusCode: number, headers: Record<string, string>, body: Readable) {
  const handle = mock(async (_request: { method: string; path: string }) => ({
    response: { statusCode, headers, body },
  }));
  const client = new S3Client({
    region: "eu-west-1",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
    forcePathStyle: true,
    maxAttempts: 1,
    requestHandler: { handle },
  });
  return { readOriginal: createOriginalReader(client, "originals"), handle };
}

describe("S3 original reader", () => {
  test("reads the original with a single GetObject request", async () => {
    const bytes = Buffer.from([255, 216, 255]);
    const { readOriginal, handle } = readerForResponse(
      200,
      { "content-length": String(bytes.length) },
      Readable.from([bytes]),
    );

    expect(await readOriginal("assets/dog photo.jpg")).toEqual(new Uint8Array(bytes));
    expect(handle).toHaveBeenCalledTimes(1);
    expect(handle.mock.calls[0][0]).toMatchObject({
      method: "GET",
      path: "/originals/assets/dog%20photo.jpg",
    });
  });

  test("closes an oversized response without reading the stream", async () => {
    const read = mock(() => {});
    const body = new Readable({ read });
    const { readOriginal } = readerForResponse(
      200,
      { "content-length": String(maxOriginalBytes + 1) },
      body,
    );

    await expect(readOriginal("assets/large.jpg")).rejects.toMatchObject({ code: "too-large" });
    expect(body.destroyed).toBe(true);
    expect(read).not.toHaveBeenCalled();
  });

  test("rejects a body that sends more than its declared length", async () => {
    const body = Readable.from([Buffer.from([1, 2, 3])]);
    const { readOriginal } = readerForResponse(200, { "content-length": "2" }, body);

    await expect(readOriginal("assets/test.jpg")).rejects.toMatchObject({
      code: "storage-unavailable",
    });
  });

  test("preserves the cause of an error while reading the body", async () => {
    const cause = new Error("read timeout");
    const body = new Readable({
      read() {
        this.destroy(cause);
      },
    });
    const { readOriginal } = readerForResponse(200, { "content-length": "1" }, body);

    await expect(readOriginal("assets/test.jpg")).rejects.toMatchObject({
      code: "storage-unavailable",
      cause,
    });
  });

  for (const [status, s3Code, code] of [
    [403, "AccessDenied", "not-found"],
    [404, "NoSuchKey", "not-found"],
    [500, "InternalError", "storage-unavailable"],
  ] as const) {
    test(`maps S3 ${status} to ${code}`, async () => {
      const { readOriginal } = readerForResponse(
        status,
        { "content-type": "application/xml" },
        Readable.from([Buffer.from(`<Error><Code>${s3Code}</Code></Error>`)]),
      );

      await expect(readOriginal("assets/missing.jpg")).rejects.toMatchObject({ code });
    });
  }
});

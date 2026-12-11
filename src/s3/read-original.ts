import { GetObjectCommand, S3ServiceException, type S3Client } from "@aws-sdk/client-s3";
import { ImageError } from "../image-error";
import { isAllowedOriginalSize, originalSizeError } from "../image/limits";
import { originalReadTimeoutMs } from "../runtime-config";

async function readBody(
  stream: ReadableStream<Uint8Array>,
  length: number | undefined,
  signal: AbortSignal,
): Promise<Uint8Array> {
  if (!isAllowedOriginalSize(length)) {
    await stream.cancel();
    throw originalSizeError();
  }

  const bytes = new Uint8Array(length);
  let offset = 0;
  await stream.pipeTo(new WritableStream<Uint8Array>({
    write(chunk) {
      if (chunk.byteLength > bytes.byteLength - offset) {
        throw new Error("S3 returned more bytes than declared");
      }
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    },
  }), { signal });

  if (offset !== bytes.byteLength) {
    throw new Error("S3 returned fewer bytes than declared");
  }
  return bytes;
}

export function createOriginalReader(client: S3Client, bucket: string) {
  return async function readOriginal(key: string): Promise<Uint8Array> {
    const signal = AbortSignal.timeout(originalReadTimeoutMs);
    try {
      const { Body, ContentLength } = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { abortSignal: signal },
      );
      if (!Body) throw new Error("S3 did not return an object body");
      return await readBody(Body.transformToWebStream(), ContentLength, signal);
    } catch (error) {
      if (error instanceof ImageError) throw error;

      // Without ListBucket, S3 can report a missing key as 403.
      if (error instanceof S3ServiceException) {
        const status = error.$metadata.httpStatusCode;
        if (status === 403 || status === 404) {
          throw new ImageError("not-found", "Image not found");
        }
      }
      throw new ImageError(
        "storage-unavailable",
        "Could not read the original from S3",
        { cause: error },
      );
    }
  };
}

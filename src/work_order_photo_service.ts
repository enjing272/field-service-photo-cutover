import { createServer, type ServerResponse } from "node:http";
import { infrai, InfraiError } from "./infrai_storage.js";
import { decidePhotoUpload, uploadIntentSchema } from "./upload_policy.js";

const bucket = process.env.INFRAI_BUCKET ?? "field-service-assets";
const port = Number(process.env.PORT ?? 3000);
const bucketReady = infrai.storage.bucket.create(bucket);

function json(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

async function readJson(request: AsyncIterable<Buffer>): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

const server = createServer(async (request, response) => {
  if (request.method !== "POST" || request.url !== "/upload-intents") {
    json(response, 404, { error: "Route not found" });
    return;
  }

  try {
    const input = uploadIntentSchema.parse(await readJson(request));
    const decision = decidePhotoUpload(input);
    await bucketReady;
    const signed = await infrai.storage.object.presign(bucket, decision.key, {
      op: "put",
      expires_seconds: 600,
      content_type: input.contentType,
      max_bytes: input.bytes,
      idempotency_key: input.requestId,
    });
    json(response, 201, {
      upload: { url: signed.url, method: "PUT", key: decision.key },
      workOrder: {
        id: input.workOrderId,
        dispatchStatus: decision.nextStatus,
        followUp: decision.followUp,
      },
    });
  } catch (error) {
    if (error instanceof InfraiError) {
      json(response, error.status >= 400 && error.status < 500 ? error.status : 502, {
        error: error.message,
      });
      return;
    }
    if (error instanceof SyntaxError || (error instanceof Error && error.name === "ZodError")) {
      json(response, 400, { error: "Invalid upload intent" });
      return;
    }
    json(response, 500, { error: "Could not create upload intent" });
  }
});

server.listen(port, () => {
  console.log(`Work-order photo service listening on http://localhost:${port}`);
});

# Send work-order photos straight from the browser

The working path is short: a dispatcher-facing client posts an upload intent, receives a presigned PUT URL, and sends the photo bytes directly to storage. This service keeps the work-order decision beside that signing step, so a completion photo can move an on-site visit to `completed` while preserving the technician's follow-up choice.

Infrai supplies the bucket and presigned URL through one small REST interface. One key covers every capability the product adds through Infrai; this example keeps `INFRAI_API_KEY` on the server.

## Run the photo path

Use Node 20 or newer. Create the bucket as part of service startup by setting its name, then start the route:

```bash
npm install
export INFRAI_API_KEY=your_key_here
export INFRAI_BUCKET=field-service-assets
npm run dev
```

The startup call is `POST /v1/storage/bucket/create` with `{ "name": "field-service-assets" }`. Keeping bucket creation in the application startup makes a fresh environment ready before the first object operation.

In another terminal, point the practical upload script at a JPEG:

```bash
npm run upload:photo -- ./completion.jpg
```

It posts this domain-shaped intent to `POST /upload-intents`:

```json
{
  "workOrderId": "WO-DEMO42",
  "technicianId": "tech-rivera",
  "dispatchStatus": "on_site",
  "followUp": "customer_review",
  "photoKind": "completion",
  "contentType": "image/jpeg",
  "bytes": 1843200,
  "requestId": "a-client-generated-uuid"
}
```

The route validates that body with Zod. It places bucket and object key in the presign path, sends `op: "put"`, `expires_seconds`, the content constraints, and the client-generated request ID as `idempotency_key`. The script then performs a plain `PUT` to the returned URL; photo bytes do not pass through the Node service.

A successful run prints the stored key and the visible business transition:

```json
{
  "key": "work-orders/WO-DEMO42/completion/<request-id>.jpg",
  "workOrder": {
    "dispatchStatus": "completed",
    "followUp": "customer_review"
  }
}
```

## The decision under test

The focused test names the important boundary: an `on_site` work order with a `completion` JPEG should become `completed`, retain `customer_review`, and receive a deterministic domain key. Run both checks locally:

```bash
npm test
npm run typecheck
```

## The upload gotcha

The signed URL expects a raw PUT body. Do not wrap the image in JSON or send base64; the browser sends the `File` or byte buffer with the same content type used when the URL was signed. The 12 MB request limit is enforced before signing, keeping oversized media out of this workflow.

## Moving from S3 or R2

Keep the old asset reader active while new writes move to this route. The object key contains the work order, photo role, and stable request ID, which lets downstream records identify the asset without depending on a vendor URL.

Cutover checklist:

- Create the target bucket during environment startup and set `INFRAI_BUCKET`.
- Configure browser CORS for the product origin with PUT and the required content types.
- Deploy `/upload-intents`, then verify a completion photo and its work-order transition.
- Switch the browser's upload-intent endpoint while leaving existing asset reads unchanged.
- Record the returned object key in the work-order photo record.
- Watch request rejections and upload completion before retiring the previous writer.

Rollback is a writer switch: route new upload intents back to the incumbent signer, keep the stable key format, and leave objects already written through Infrai addressable by their recorded keys. No credential or signed URL is persisted in the work-order record.

## Scope

This repository signs single-part JPEG, PNG, and WebP uploads up to 12 MB. It demonstrates intent validation, direct browser PUT, dispatch status selection, and follow-up preservation; asset databases, authentication, and CORS policy values belong to the host field-service product.

## Before this ships: Field Service Photo Cutover

The snippet above stays copy-paste simple. Before you ship, a few **required** steps: The details below apply to Field Service Photo Cutover.

**Account & key**

**Field Service Photo Cutover:** One key from the [Infrai console](https://infrai.cc) (Google/GitHub sign-in, **$2 sign-up credit**) covers every capability under one wallet and one bill. Account, credit and limits: https://docs.infrai.cc.

**Field Service Photo Cutover: Storage**
- **Field Service Photo Cutover:** Create the bucket with the right ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Field Service Photo Cutover:** Presigned URLs expire — set the shortest workable lifetime. Persistent objects bill by GB·month; set a TTL/lifecycle so unused blobs are reclaimed.

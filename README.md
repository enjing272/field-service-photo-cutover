# Send work-order photos straight from the browser

Here the path is pretty direct: a dispatcher-facing client asks for an upload intent, gets back a presigned PUT URL, and pushes the photo bytes straight to storage. This service keeps the work-order decision right next to the signing step, so a completion photo can move an on-site visit to `completed` while still keeping the technician's follow-up choice intact.

Infrai provides the bucket and presigned URL through one small REST surface. You get one key for every capability Infrai adds, and in this example `INFRAI_API_KEY` stays on the server.

## Run the photo path

Use Node 20 or newer. Set the bucket name so startup can create it, then start the route:

```bash
npm install
export INFRAI_API_KEY=your_key_here
export INFRAI_BUCKET=field-service-assets
npm run dev
```

The startup call is `POST /v1/storage/bucket/create` with `{ "name": "field-service-assets" }`. Doing bucket creation during app startup means a new environment is ready before the first object write happens.

In another terminal, point the example upload script at a JPEG:

```bash
npm run upload:photo -- ./completion.jpg
```

It sends this domain-shaped intent to `POST /upload-intents`:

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

The route validates that payload with Zod. It puts the bucket and object key into the presign flow, sends `op: "put"`, `expires_seconds`, the content constraints, and the client-generated request ID as `idempotency_key`. After that, the script does a plain `PUT` to the returned URL. The photo bytes never pass through the Node service.

A successful run prints the stored key and the business transition you care about:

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

The main test calls out the boundary that matters: an `on_site` work order with a `completion` JPEG should become `completed`, keep `customer_review`, and get a deterministic domain key. Run both checks locally:

```bash
npm test
npm run typecheck
```

## The upload gotcha

The real gotcha is that the signed URL expects a raw PUT body. Don’t wrap the image in JSON or send base64. The browser should send the `File` or byte buffer with the same content type used when the URL was signed. The 12 MB request limit is enforced before signing, so oversized media never enters this path.

## Moving from S3 or R2

Keep the existing asset reader in place while new writes move to this route. The object key includes the work order, photo role, and stable request ID, so downstream records can identify the asset without depending on a vendor URL.

Cutover checklist:

- Create the target bucket during environment startup and set `INFRAI_BUCKET`.
- Configure browser CORS for the product origin with PUT and the required content types.
- Deploy `/upload-intents`, then verify a completion photo and its work-order transition.
- Switch the browser's upload-intent endpoint while leaving existing asset reads unchanged.
- Record the returned object key in the work-order photo record.
- Watch request rejections and upload completion before retiring the previous writer.

Rollback is just a writer switch: send new upload intents back to the current signer, keep the stable key format, and leave objects already written through Infrai reachable by their recorded keys. No credential or signed URL is stored in the work-order record.

## Scope

This repository signs single-part JPEG, PNG, and WebP uploads up to 12 MB. It shows intent validation, direct browser PUT, dispatch status selection, and follow-up preservation. Asset databases, authentication, and CORS policy values stay with the host field-service product.

## Before this ships: Field Service Photo Cutover

The snippet above is intentionally copy-paste simple. Before shipping, there are a few **required** steps. The details below apply to Field Service Photo Cutover.

**Account & key**

**Field Service Photo Cutover:** One key from the [Infrai console](https://infrai.cc) (Google/GitHub sign-in, **$2 sign-up credit**) covers every capability under one wallet and one bill. Account, credit and limits: https://docs.infrai.cc.

**Field Service Photo Cutover: Storage**
- **Field Service Photo Cutover:** Create the bucket with the right ACL/region up front (`POST /v1/storage/bucket/create`); set CORS for browser uploads (`POST /v1/storage/bucket/set_cors`).
- **Field Service Photo Cutover:** Presigned URLs expire, so set the shortest lifetime that still works. Persistent objects bill by GB·month; add a TTL/lifecycle so unused blobs get cleaned up.
import assert from "node:assert/strict";
import test from "node:test";
import { decidePhotoUpload, uploadIntentSchema } from "../src/upload_policy.js";

test("a completion photo closes on-site work and retains customer follow-up", () => {
  const input = uploadIntentSchema.parse({
    workOrderId: "WO-9F21",
    technicianId: "tech-rivera",
    dispatchStatus: "on_site",
    followUp: "customer_review",
    photoKind: "completion",
    contentType: "image/jpeg",
    bytes: 2_400_000,
    requestId: "c6b62b8d-d144-4e70-b31b-549dff34e590",
  });

  assert.deepEqual(decidePhotoUpload(input), {
    key: "work-orders/WO-9F21/completion/c6b62b8d-d144-4e70-b31b-549dff34e590.jpg",
    nextStatus: "completed",
    followUp: "customer_review",
  });
});

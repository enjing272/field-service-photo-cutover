import { readFile } from "node:fs/promises";

const photoPath = process.argv[2];
if (!photoPath) throw new Error("Pass a JPEG path as the first argument");

const photo = await readFile(photoPath);
const requestId = crypto.randomUUID();
const intentResponse = await fetch("http://localhost:3000/upload-intents", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    workOrderId: "WO-DEMO42",
    technicianId: "tech-rivera",
    dispatchStatus: "on_site",
    followUp: "customer_review",
    photoKind: "completion",
    contentType: "image/jpeg",
    bytes: photo.byteLength,
    requestId,
  }),
});
if (!intentResponse.ok) throw new Error(await intentResponse.text());
const intent = (await intentResponse.json()) as {
  upload: { url: string; method: "PUT"; key: string };
  workOrder: { dispatchStatus: string; followUp: string };
};

const uploadResponse = await fetch(intent.upload.url, {
  method: intent.upload.method,
  headers: { "Content-Type": "image/jpeg" },
  body: photo,
});
if (!uploadResponse.ok) throw new Error(`Photo upload returned ${uploadResponse.status}`);

console.log(JSON.stringify({ key: intent.upload.key, workOrder: intent.workOrder }, null, 2));

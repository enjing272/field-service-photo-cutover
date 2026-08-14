import { z } from "zod";

export const uploadIntentSchema = z.object({
  workOrderId: z.string().regex(/^WO-[A-Z0-9]{4,20}$/),
  technicianId: z.string().min(2).max(64),
  dispatchStatus: z.enum(["assigned", "en_route", "on_site", "completed"]),
  followUp: z.enum(["none", "customer_review", "return_visit"]),
  photoKind: z.enum(["arrival", "repair", "completion"]),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  bytes: z.number().int().positive().max(12_000_000),
  requestId: z.string().uuid(),
});

export type UploadIntent = z.infer<typeof uploadIntentSchema>;

export type UploadDecision = {
  key: string;
  nextStatus: UploadIntent["dispatchStatus"];
  followUp: UploadIntent["followUp"];
};

export function decidePhotoUpload(input: UploadIntent): UploadDecision {
  const nextStatus =
    input.dispatchStatus === "assigned" && input.photoKind === "arrival"
      ? "en_route"
      : input.dispatchStatus === "en_route" && input.photoKind === "arrival"
        ? "on_site"
        : input.dispatchStatus === "on_site" && input.photoKind === "completion"
          ? "completed"
          : input.dispatchStatus;

  const extension = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  }[input.contentType];

  return {
    key: `work-orders/${input.workOrderId}/${input.photoKind}/${input.requestId}.${extension}`,
    nextStatus,
    followUp: input.followUp,
  };
}

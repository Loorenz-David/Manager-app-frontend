import { z } from "zod";

import { apiClient } from "@/lib/api-client";
import { ApiEnvelopeSchema } from "@/types/api";
import type { UpholsteryInventoryId } from "@/types/common";
import {
  PendingSeatImageSchema,
  PendingSeatRawItemSchema,
} from "@/features/pending-upholstery";

const RequirementRowSchema = z.object({
  requirement: z.object({
    client_id: z.string(),
    item_upholstery_id: z.string(),
    state: z.string(),
    amount_meters: z.string().nullable(),
    created_at: z.string().nullable(),
    completed_at: z.string().nullable(),
  }),
  task: z
    .object({
      client_id: z.string(),
      task_scalar_id: z.number().int(),
      state: z.string(),
      title: z.string().nullable().optional(),
    })
    .passthrough()
    .nullable(),
  primary_item: PendingSeatRawItemSchema.nullable(),
  item_images: z.array(PendingSeatImageSchema),
});
export type InventoryRequirementRow = z.infer<typeof RequirementRowSchema>;

const InventoryRequirementsPageSchema = z.object({
  requirements_pagination: z.object({
    items: z.array(RequirementRowSchema),
    limit: z.number(),
    offset: z.number(),
    has_more: z.boolean(),
  }),
  total_count: z.number().int(),
  total_meters: z.string().nullable(),
});
export type InventoryRequirementsPage = z.infer<
  typeof InventoryRequirementsPageSchema
>;

const ResponseSchema = ApiEnvelopeSchema(InventoryRequirementsPageSchema).extend({
  ok: z.literal(true),
});

export async function listUpholsteryInventoryRequirements(
  inventoryId: UpholsteryInventoryId,
  params: { states: readonly string[]; limit?: number; offset?: number },
): Promise<InventoryRequirementsPage> {
  const parsed = await apiClient.get(
    `/api/v1/upholstery-inventories/${inventoryId}/requirements`,
    ResponseSchema,
    {
      states: params.states.join(","),
      limit: params.limit,
      offset: params.offset,
    },
  );
  return parsed.data;
}

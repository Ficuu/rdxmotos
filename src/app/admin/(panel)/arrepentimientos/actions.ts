"use server";

import { assertId } from "@/lib/admin/parse";
import { revalidatePath } from "next/cache";
import { fail, fromError, fromZodError, ok, type ActionState } from "@/lib/action-state";
import { withdrawalResolutionSchema } from "@/lib/admin/schemas";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";

export async function resolveWithdrawalAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  assertId(id);
  const admin = await requireAdmin();
  const parsed = withdrawalResolutionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);
  try {
    const { count } = await db().withdrawalRequest.updateMany({
      where: { id, status: "RECEIVED" },
      data: { status: "RESOLVED", resolutionNote: parsed.data.resolutionNote ?? null, resolvedAt: new Date(), resolvedById: admin.id },
    });
    if (count === 0) return fail("La solicitud no existe o ya estaba resuelta.");
  } catch (error) {
    return fromError(error);
  }
  revalidatePath(`/admin/arrepentimientos/${id}`);
  revalidatePath("/admin/arrepentimientos");
  revalidatePath("/admin");
  return ok("Solicitud marcada como resuelta.");
}

"use server";

import { assertId } from "@/lib/admin/parse";
import { revalidatePath } from "next/cache";
import { fromError, ok, type ActionState } from "@/lib/action-state";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";

export async function deleteSubscriberAction(id: string): Promise<ActionState> {
  assertId(id);
  await requireAdmin();
  try {
    await db().newsletterSubscriber.delete({ where: { id } });
  } catch (error) {
    return fromError(error);
  }
  revalidatePath("/admin/suscriptores");
  return ok("Suscriptor eliminado.");
}

import { cache } from "react";
import { db } from "@/lib/db";

export const PRIVACY_SLUG = "politica-de-privacidad";

/** El link a la política de privacidad solo se muestra si la página está publicada. */
export const isPrivacyPolicyPublished = cache(async (): Promise<boolean> => {
  const page = await db().page.findFirst({ where: { slug: PRIVACY_SLUG, published: true }, select: { id: true } });
  return page !== null;
});

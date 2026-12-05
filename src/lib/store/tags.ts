import type { TagView } from "@/components/ui/tag-badge";

export interface TagWithPromotion extends TagView {
  active: boolean;
  promotion: { active: boolean; startsAt: Date | null; endsAt: Date | null } | null;
}

/** Un tag se muestra si está activo y, si tiene promoción, la promoción está activa y vigente. */
export function isTagVisible(tag: TagWithPromotion, now: Date): boolean {
  if (!tag.active) return false;
  const p = tag.promotion;
  if (!p) return true;
  if (!p.active) return false;
  if (p.startsAt && p.startsAt > now) return false;
  if (p.endsAt && p.endsAt < now) return false;
  return true;
}

export function visibleTags(tags: TagWithPromotion[], now: Date): TagView[] {
  return tags
    .filter((t) => isTagVisible(t, now))
    .map(({ id, label, type, bgColor, textColor }) => ({ id, label, type, bgColor, textColor }));
}

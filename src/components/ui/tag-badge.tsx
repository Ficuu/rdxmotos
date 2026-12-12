export interface TagView {
  id: string;
  label: string;
  type: "BADGE" | "PROMO";
  bgColor: string;
  textColor: string;
}

/** Etiqueta en píldora sobre la imagen ("2x1", "Envío gratis"). Los colores vienen validados como #RRGGBB. */
export function TagBadge({ tag }: { tag: Pick<TagView, "label" | "bgColor" | "textColor"> }) {
  return (
    <span className="badge-circle" style={{ background: tag.bgColor, color: tag.textColor }}>
      {tag.label}
    </span>
  );
}

/** Texto de promoción ("¡Llevá 2 y pagá 1!"). */
export function PromoText({ tag }: { tag: Pick<TagView, "label" | "bgColor" | "textColor"> }) {
  return (
    <p className="promo-text" style={{ color: tag.bgColor }}>
      {tag.label}
    </p>
  );
}

export function BadgeStack({ tags }: { tags: TagView[] }) {
  const badges = tags.filter((t) => t.type === "BADGE");
  if (badges.length === 0) return null;
  return (
    <div className="badges">
      {badges.map((t) => (
        <TagBadge key={t.id} tag={t} />
      ))}
    </div>
  );
}

import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatARS } from "@/lib/money";
import { parsePromotionRule, type PromotionRule } from "@/lib/pricing/promotion-config";
import { Empty, PageHeader } from "../_components/ui";
import { PromotionForm } from "./promotion-form";

export const metadata: Metadata = { title: "Promociones" };

function describe(rule: PromotionRule): string {
  const scope = rule.scope === "ALL" ? "todos los productos" : "productos con tag";
  switch (rule.type) {
    case "BUY_X_PAY_Y":
      return `Llevá ${rule.buy} y pagá ${rule.pay} · ${scope}`;
    case "PERCENTAGE":
      return `${rule.percent}% de descuento · ${scope}`;
    case "FREE_SHIPPING_OVER":
      return rule.minSubtotal > 0 ? `Envío gratis desde ${formatARS(rule.minSubtotal)} · ${scope}` : `Envío gratis · ${scope}`;
  }
}

function state(p: { active: boolean; startsAt: Date | null; endsAt: Date | null }, now: Date): { label: string; className: string } {
  if (!p.active) return { label: "Pausada", className: "status status-CANCELLED" };
  if (p.startsAt && p.startsAt > now) return { label: "Programada", className: "status status-PENDING_PAYMENT" };
  if (p.endsAt && p.endsAt < now) return { label: "Terminada", className: "status status-CANCELLED" };
  return { label: "Vigente", className: "status status-DELIVERED" };
}

export default async function PromotionsPage() {
  await requireAdmin();
  const now = new Date();
  const promotions = await db().promotion.findMany({
    orderBy: [{ active: "desc" }, { createdAt: "desc" }],
    include: { tags: { select: { id: true, label: true, _count: { select: { products: true } } } } },
  });
  return (
    <>
      <PageHeader title="Promociones" />
      <p className="muted">
        Orden de aplicación: primero “Llevá X y pagá Y”, después los porcentajes (si un producto tiene varios, vale el mayor), después el descuento por medio de pago y por último el
        envío.
      </p>
      <div className="admin-grid">
        <section className="card">
          {promotions.length === 0 ? (
            <Empty>Todavía no hay promociones.</Empty>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Promoción</th>
                  <th>Tags</th>
                  <th>Vigencia</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {promotions.map((p) => {
                  let detail: string;
                  try {
                    detail = describe(parsePromotionRule(p.type, p.config));
                  } catch {
                    detail = "Configuración inválida: no se aplica";
                  }
                  const s = state(p, now);
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={`/admin/promociones/${p.id}`}>
                          <strong>{p.name}</strong>
                        </Link>
                        <div className="muted small">{detail}</div>
                      </td>
                      <td className="small">
                        {p.tags.length ? p.tags.map((t) => `${t.label} (${t._count.products})`).join(", ") : <span className="muted">—</span>}
                      </td>
                      <td className="small">
                        {p.startsAt ? formatDateTime(p.startsAt) : "Siempre"} → {p.endsAt ? formatDateTime(p.endsAt) : "sin fin"}
                      </td>
                      <td>
                        <span className={s.className}>{s.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
        <section className="card">
          <h2>Nueva promoción</h2>
          <PromotionForm />
        </section>
      </div>
    </>
  );
}

export type OrderStatus = "PENDING_PAYMENT" | "PAID" | "PREPARING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
export type DeliveryMethod = "HOME" | "BRANCH" | "PICKUP";
export type PaymentMethod = "TRANSFER" | "CASH";

export interface OrderState {
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Pendiente de pago",
  PAID: "Pagado",
  PREPARING: "En preparación",
  SHIPPED: "Despachado",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};

/** Envío a domicilio o sucursal. */
const SHIPPING: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ["PAID", "CANCELLED"],
  PAID: ["PREPARING", "CANCELLED"],
  PREPARING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

/** Retiro en el local: nunca pasa por SHIPPED. */
const PICKUP: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ["PAID", "CANCELLED"],
  PAID: ["PREPARING", "CANCELLED"],
  PREPARING: ["DELIVERED", "CANCELLED"],
  SHIPPED: [],
  DELIVERED: [],
  CANCELLED: [],
};

/** Estados siguientes válidos para un pedido. */
export function nextStatuses(order: OrderState): OrderStatus[] {
  const table = order.deliveryMethod === "PICKUP" ? PICKUP : SHIPPING;
  const next = [...table[order.status]];
  // Efectivo con retiro: se cobra al entregar, así que de PAID se puede pasar directo a DELIVERED.
  if (order.deliveryMethod === "PICKUP" && order.paymentMethod === "CASH" && order.status === "PAID") {
    next.push("DELIVERED");
  }
  return next;
}

export function canTransition(order: OrderState, to: OrderStatus): boolean {
  return nextStatuses(order).includes(to);
}

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: OrderStatus,
    readonly to: OrderStatus,
  ) {
    super(`No se puede pasar de "${ORDER_STATUS_LABELS[from]}" a "${ORDER_STATUS_LABELS[to]}"`);
    this.name = "InvalidTransitionError";
  }
}

export function assertTransition(order: OrderState, to: OrderStatus): void {
  if (!canTransition(order, to)) throw new InvalidTransitionError(order.status, to);
}

/** Qué pasa con el stock en una transición válida. */
export function stockEffect(from: OrderStatus, to: OrderStatus): "decrement" | "restore" | "none" {
  if (to === "PAID") return "decrement";
  if (to === "CANCELLED" && (from === "PAID" || from === "PREPARING")) return "restore";
  return "none";
}

export function formatOrderNumber(n: number): string {
  return `RDX-${String(n).padStart(6, "0")}`;
}

/** Acepta "RDX-000123", "rdx-123" o "123". */
export function parseOrderNumber(text: string): number | null {
  const match = /^(?:rdx-?)?0*(\d{1,9})$/i.exec(text.trim());
  return match ? Number(match[1]) : null;
}

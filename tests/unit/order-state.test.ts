import { describe, expect, it } from "vitest";
import {
  assertTransition,
  canTransition,
  formatOrderNumber,
  InvalidTransitionError,
  nextStatuses,
  parseOrderNumber,
  stockEffect,
  type DeliveryMethod,
  type OrderStatus,
  type PaymentMethod,
} from "@/lib/orders/state-machine";

const ALL: OrderStatus[] = ["PENDING_PAYMENT", "PAID", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED"];
const order = (status: OrderStatus, deliveryMethod: DeliveryMethod = "HOME", paymentMethod: PaymentMethod = "TRANSFER") => ({
  status,
  deliveryMethod,
  paymentMethod,
});

/** Verifica la tabla completa: lo listado es válido y todo lo demás se rechaza. */
function expectExactly(delivery: DeliveryMethod, payment: PaymentMethod, from: OrderStatus, valid: OrderStatus[]) {
  for (const to of ALL) {
    expect(canTransition(order(from, delivery, payment), to), `${delivery}/${payment}: ${from} → ${to}`).toBe(
      valid.includes(to),
    );
  }
}

describe("envío (domicilio y sucursal)", () => {
  for (const delivery of ["HOME", "BRANCH"] as const) {
    it(`${delivery}: PENDING_PAYMENT → PAID → PREPARING → SHIPPED → DELIVERED`, () => {
      expectExactly(delivery, "TRANSFER", "PENDING_PAYMENT", ["PAID", "CANCELLED"]);
      expectExactly(delivery, "TRANSFER", "PAID", ["PREPARING", "CANCELLED"]);
      expectExactly(delivery, "TRANSFER", "PREPARING", ["SHIPPED", "CANCELLED"]);
      expectExactly(delivery, "TRANSFER", "SHIPPED", ["DELIVERED"]);
      expectExactly(delivery, "TRANSFER", "DELIVERED", []);
      expectExactly(delivery, "TRANSFER", "CANCELLED", []);
    });
  }

  it("no se puede saltear el pago ni la preparación", () => {
    expect(canTransition(order("PENDING_PAYMENT"), "SHIPPED")).toBe(false);
    expect(canTransition(order("PAID"), "SHIPPED")).toBe(false);
    expect(canTransition(order("PAID"), "DELIVERED")).toBe(false);
  });
});

describe("retiro en el local", () => {
  it("con transferencia: PENDING_PAYMENT → PAID → PREPARING → DELIVERED, sin SHIPPED", () => {
    expectExactly("PICKUP", "TRANSFER", "PENDING_PAYMENT", ["PAID", "CANCELLED"]);
    expectExactly("PICKUP", "TRANSFER", "PAID", ["PREPARING", "CANCELLED"]);
    expectExactly("PICKUP", "TRANSFER", "PREPARING", ["DELIVERED", "CANCELLED"]);
    expectExactly("PICKUP", "TRANSFER", "SHIPPED", []);
  });

  it("con efectivo: de PAID se puede entregar directo (cobro y entrega en el mismo momento)", () => {
    expectExactly("PICKUP", "CASH", "PAID", ["PREPARING", "CANCELLED", "DELIVERED"]);
    expectExactly("PICKUP", "CASH", "PREPARING", ["DELIVERED", "CANCELLED"]);
  });

  it("nunca permite SHIPPED", () => {
    for (const payment of ["TRANSFER", "CASH"] as const) {
      for (const from of ALL) expect(canTransition(order(from, "PICKUP", payment), "SHIPPED")).toBe(false);
    }
  });
});

describe("assertTransition", () => {
  it("lanza un error descriptivo ante una transición inválida", () => {
    expect(() => assertTransition(order("DELIVERED"), "CANCELLED")).toThrow(InvalidTransitionError);
    expect(() => assertTransition(order("DELIVERED"), "CANCELLED")).toThrow('No se puede pasar de "Entregado" a "Cancelado"');
    expect(() => assertTransition(order("PAID"), "PREPARING")).not.toThrow();
  });

  it("nextStatuses no repite estados", () => {
    const next = nextStatuses(order("PAID", "PICKUP", "CASH"));
    expect(new Set(next).size).toBe(next.length);
  });
});

describe("efecto en el stock", () => {
  it("descuenta al pasar a PAID", () => {
    expect(stockEffect("PENDING_PAYMENT", "PAID")).toBe("decrement");
  });

  it("repone al cancelar un pedido pagado o en preparación", () => {
    expect(stockEffect("PAID", "CANCELLED")).toBe("restore");
    expect(stockEffect("PREPARING", "CANCELLED")).toBe("restore");
  });

  it("no toca el stock al cancelar un pedido impago ni en otras transiciones", () => {
    expect(stockEffect("PENDING_PAYMENT", "CANCELLED")).toBe("none");
    expect(stockEffect("PAID", "PREPARING")).toBe("none");
    expect(stockEffect("SHIPPED", "DELIVERED")).toBe("none");
  });
});

describe("número de pedido", () => {
  it("formatea con seis dígitos", () => {
    expect(formatOrderNumber(123)).toBe("RDX-000123");
    expect(formatOrderNumber(1234567)).toBe("RDX-1234567");
  });

  it("interpreta lo que escribe el comprador", () => {
    expect(parseOrderNumber("RDX-000123")).toBe(123);
    expect(parseOrderNumber(" rdx123 ")).toBe(123);
    expect(parseOrderNumber("123")).toBe(123);
    expect(parseOrderNumber("ABC-1")).toBeNull();
    expect(parseOrderNumber("")).toBeNull();
  });
});

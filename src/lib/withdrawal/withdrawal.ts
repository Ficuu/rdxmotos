import { randomInt } from "node:crypto";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { parseOrderNumber } from "@/lib/orders/state-machine";
import { optionalText, text } from "@/lib/validation/checkout";

/** Sin 0/O, 1/I/L para que el código se pueda dictar por teléfono. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const WITHDRAWAL_CODE_RE = /^ARR-[A-HJKMNP-Z2-9]{8}$/;

export function generateWithdrawalCode(): string {
  let code = "ARR-";
  for (let i = 0; i < 8; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

export const withdrawalSchema = z.object({
  name: text(3, 120),
  email: z.email("Email inválido").max(200),
  phone: z
    .string()
    .trim()
    .regex(/^([0-9+()\-\s]{8,20})?$/, "Teléfono inválido")
    .optional()
    .transform((v) => (v ? v : undefined)),
  orderNumber: optionalText(20),
  comment: optionalText(1000),
});

export type WithdrawalInput = z.infer<typeof withdrawalSchema>;

/**
 * Registra la solicitud. Siempre se guarda, aunque el pedido no aparezca: el comprador no tiene
 * que acreditar nada para arrepentirse. Si el número y el email coinciden con un pedido, se vincula.
 */
export async function createWithdrawalRequest(db: PrismaClient, input: WithdrawalInput): Promise<{ code: string; orderId: string | null }> {
  const email = input.email.trim();
  const number = input.orderNumber ? parseOrderNumber(input.orderNumber) : null;
  const order =
    number === null
      ? null
      : await db.order.findFirst({ where: { number, customerEmail: { equals: email, mode: "insensitive" } }, select: { id: true } });
  for (let attempt = 0; ; attempt++) {
    const code = generateWithdrawalCode();
    try {
      await db.withdrawalRequest.create({
        data: {
          code,
          orderId: order?.id ?? null,
          orderNumberInput: input.orderNumber ?? null,
          customerName: input.name,
          customerEmail: email,
          customerPhone: input.phone ?? null,
          comment: input.comment ?? null,
        },
      });
      return { code, orderId: order?.id ?? null };
    } catch (error) {
      // Choque de códigos (improbable): se reintenta con otro.
      if (attempt < 3 && (error as { code?: string }).code === "P2002") continue;
      throw error;
    }
  }
}

export const WITHDRAWAL_STATUS_LABELS = { RECEIVED: "Recibida", RESOLVED: "Resuelta" } as const;

import { describe, expect, it } from "vitest";
import { pageSchema } from "@/lib/admin/schemas";
import { PRIVACY_TEMPLATE } from "../../prisma/privacy-template";

describe("páginas con datos por completar", () => {
  it("se pueden guardar sin publicar", () => {
    expect(pageSchema.safeParse({ title: "Política de privacidad", content: PRIVACY_TEMPLATE }).success).toBe(true);
  });

  it("no se pueden publicar mientras quede algo marcado", () => {
    const result = pageSchema.safeParse({ title: "Política de privacidad", content: PRIVACY_TEMPLATE, published: "on" });
    expect(result.success).toBe(false);
    expect(result.error!.issues[0]!.path).toEqual(["content"]);
  });

  it("se publican una vez completadas", () => {
    const filled = PRIVACY_TEMPLATE.replace(/\[COMPLETAR[^\]]*\]/g, "dato");
    expect(pageSchema.safeParse({ title: "Política de privacidad", content: filled, published: "on" }).success).toBe(true);
  });
});

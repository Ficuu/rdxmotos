import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/carrito", "/checkout", "/pedido/", "/seguimiento/", "/buscar"] },
    sitemap: `${env().APP_URL}/sitemap.xml`,
  };
}

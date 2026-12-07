import type { NextConfig } from "next";
import { NON_PAGE_CSP } from "./src/lib/security/csp";

const isDev = process.env.NODE_ENV !== "production";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  // Solo en producción, que se sirve siempre por HTTPS. Sin includeSubDomains hasta conocer el dominio.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]),
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // `next dev` no genera AGENTS.md en la raíz del repo.
  agentRules: false,
  serverExternalPackages: ["@prisma/client", "@prisma/adapter-pg", "pg"],
  images: {
    // Solo imágenes propias: las subidas desde el panel (nombres aleatorios e inmutables) y la marca.
    localPatterns: [
      { pathname: "/uploads/**", search: "" },
      { pathname: "/brand/**", search: "" },
    ],
    formats: ["image/webp"],
    minimumCacheTTL: 31_536_000,
  },
  experimental: {
    agentUpgrade: false,
    // Subida de imágenes desde el panel: hasta 5 archivos de 5 MB por envío.
    serverActions: { bodySizeLimit: "26mb" },
    proxyClientMaxBodySize: "26mb",
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Las páginas reciben su CSP con nonce en src/proxy.ts; lo que no es página no carga nada.
      ...["/api/:path*", "/uploads/:path*"].map((source) => ({ source, headers: [{ key: "Content-Security-Policy", value: NON_PAGE_CSP }] })),
    ];
  },
};

export default nextConfig;

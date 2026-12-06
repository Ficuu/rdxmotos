import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Next necesita scripts y estilos inline para hidratar la página.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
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
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;

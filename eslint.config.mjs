import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    // El panel muestra las imágenes subidas tal cual: no pasan por el optimizador de next/image.
    files: ["src/app/admin/**"],
    rules: { "@next/next/no-img-element": "off" },
  },
  { ignores: [".next/**", "out/**", "node_modules/**", "src/generated/**", "next-env.d.ts"] },
];

export default config;

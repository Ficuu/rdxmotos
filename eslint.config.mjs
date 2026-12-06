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
  {
    // Los fixtures de Playwright reciben una función `use` que no es un hook de React.
    files: ["e2e/**"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  { ignores: [".next/**", "out/**", "node_modules/**", "src/generated/**", "next-env.d.ts", "test-results/**", "playwright-report/**"] },
];

export default config;

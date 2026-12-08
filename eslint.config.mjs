import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: [".next/**", "out/**", "app/generated/**", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals"),
  ...compat.extends("next/typescript").map(rules => ({
    ...rules,
    files: ["**/*.{ts,tsx,mts,cts}"],
  })),
];

export default config;

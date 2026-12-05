import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const nextConfig = compat.extends("next/core-web-vitals", "next/typescript");

/**
 * eslint-config-next already loads these plugins; reuse the same instances (ESLint refuses two different
 * objects under one plugin name) instead of adding them as direct dependencies.
 */
const pluginFromNext = (name) => nextConfig.find((c) => c.plugins?.[name])?.plugins[name];
const jsxA11y = pluginFromNext("jsx-a11y");
const typescript = pluginFromNext("@typescript-eslint");
if (!jsxA11y || !typescript) throw new Error("eslint-config-next no longer provides jsx-a11y and @typescript-eslint");

const eslintConfig = [
  ...nextConfig,
  {
    files: ["**/*.{ts,tsx}"],
    plugins: { "jsx-a11y": jsxA11y, "@typescript-eslint": typescript },
    rules: {
      // Next enables a handful of accessibility rules as warnings; hold every component to the strict set instead.
      ...jsxA11y.configs.strict.rules,
      "@typescript-eslint/no-non-null-assertion": "error",
      eqeqeq: ["error", "always"],
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-nested-ternary": "error",
      "prefer-const": "error",
    },
  },
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts"],
  },
];

export default eslintConfig;

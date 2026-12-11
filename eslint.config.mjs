import nextPlugin from "@next/eslint-plugin-next";
import tseslint from "typescript-eslint";

export default [
  {
    ignores: [
      "**/.next/**",
      "**/dist/**",
      "**/dist-test/**",
      "**/.turbo/**",
      "**/next-env.d.ts",
      "apps/api/src/generated/**",
      ".foundation-cache/**",
    ],
  },
  ...tseslint.configs.recommended,
  {
    ...nextPlugin.configs["core-web-vitals"],
    files: ["apps/web/**/*.{js,mjs,ts,tsx}"],
    settings: { next: { rootDir: "apps/web" } },
  },
  {
    files: ["apps/web/**/*.{js,mjs,ts,tsx}", "apps/api/**/*.{js,mjs,ts}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            "**/apps/api/**",
            "**/apps/web/**",
            "@build-control/api",
            "@build-control/web",
          ],
        },
      ],
    },
  },
];

import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  { ignores: [".next/**", "src/generated/**", "playwright-report/**", "test-results/**"] },
  ...next,
  ...ts,
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/db/**"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/db/client", "**/db/client", "@/generated/prisma/client"],
              message: "Use db.forContext() from @/db, so row-level security applies.",
            },
          ],
        },
      ],
    },
  },
];
export default config;

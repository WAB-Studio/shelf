import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  // RNF-16: a section seen in the last 30 s comes back from the tab's router cache instead of a new render behind
  // the skeleton. The cache is one tab's memory, never shared across users, and every write action's `refresh()`
  // or `revalidatePath()` empties it.
  experimental: {
    staleTimes: { dynamic: 30, static: 180 },
  },
  // Not a full CSP: it carries `frame-ancestors` alone, so no other site can
  // frame a screen, and sets no script or style directive.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
        ],
      },
    ];
  },
};

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

export default withNextIntl(nextConfig);

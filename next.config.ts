import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Fotka kupónu, zmenšená v prohlížeči.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  async redirects() {
    // Doporučení je od Fáze 3 součástí stránky Nakoupit.
    return [{ source: "/doporuceni", destination: "/nakoupit?podle=chuti", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);

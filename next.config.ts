import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Podle verze service worker pozná, že má stáhnout novou offline kopii.
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) ?? String(Date.now()) },
  // Katalog čte server ze souboru, do nasazení se proto musí přibalit.
  outputFileTracingIncludes: { "/api/produkty": ["./data/katalog.json"], "/**": ["./data/katalog.json"] },
  // Fotka kupónu, zmenšená v prohlížeči.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  async redirects() {
    // Doporučení je od Fáze 3 součástí stránky Nakoupit.
    return [{ source: "/doporuceni", destination: "/nakoupit?podle=chuti", permanent: false }];
  },
  // Content-Security-Policy se skládá pro každou stránku zvlášť v src/proxy.ts.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Strict-Transport-Security", value: "max-age=63072000" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        // Obrázky mají v adrese otisk obsahu, takže se stará kopie nikdy nepoužije omylem.
        source: "/art.svg", has: [{ type: "query", key: "v" }],
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);

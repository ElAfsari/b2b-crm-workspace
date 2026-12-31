import type { NextConfig } from "next";

const config: NextConfig = {
  // Loads its WebAssembly files from its own folder, so it cannot be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        // Other sites may not show the app in a frame, where they could trick people into clicking.
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default config;

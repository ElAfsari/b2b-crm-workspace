import type { NextConfig } from "next";

const config: NextConfig = {
  // Loads its WebAssembly files from its own folder, so it cannot be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default config;

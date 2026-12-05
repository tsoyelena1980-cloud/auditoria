import type { NextConfig } from "next";

try {
  process.loadEnvFile();
} catch {
  // .env is optional for build
}

const webOrigin = process.env.WEBAPP_URL ? new URL(process.env.WEBAPP_URL).hostname : "";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pg", "bcryptjs", "grammy", "embedded-postgres"],
  allowedDevOrigins: ["127.0.0.1", "*.loca.lt", "*.trycloudflare.com", webOrigin].filter(Boolean),
  poweredByHeader: false,
};

export default nextConfig;

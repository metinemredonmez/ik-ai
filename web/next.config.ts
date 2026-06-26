import type { NextConfig } from "next";

// FastAPI backend'i proxy'le: React app /api/* çağırır, Next backend'e iletir (CORS yok).
const backend = process.env.BACKEND_URL || "http://localhost:8137";

const nextConfig: NextConfig = {
  output: "standalone", // slim Docker imajı (.next/standalone/server.js)
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
};

export default nextConfig;

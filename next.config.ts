import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // Old paths, kept so printed QR codes and bookmarks still work.
      { source: "/gallery/:id", destination: "/g/:id", permanent: true },
      { source: "/admin", destination: "/dashboard", permanent: true },
      { source: "/admin/:path*", destination: "/dashboard/:path*", permanent: true },
      { source: "/live", destination: "/dashboard/gallery/live", permanent: true },
      { source: "/dashboard/live", destination: "/dashboard/gallery/live", permanent: true },
    ];
  },
};

export default nextConfig;

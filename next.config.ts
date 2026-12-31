import { createHmac } from "node:crypto";
import type { NextConfig } from "next";

const secret = process.env.CLOUDINARY_API_SECRET;

const nextConfig: NextConfig = {
  // The booth itself is at an address that nobody can guess; src/proxy.ts shows it at /booth to paired photoboxes.
  // It is part of the build, so that both always agree on it. Only the server may use it.
  env: { BOOTH_ADDRESS: secret ? createHmac("sha256", secret).update("quickpic booth address").digest("hex") : "kiosk" },
  // Each language of the website and the app have their own <html>, so a page for unknown addresses can't share one.
  experimental: { globalNotFound: true },
  poweredByHeader: false,
  async redirects() {
    return [
      // Old paths, kept so printed QR codes and bookmarks still work.
      { source: "/gallery/:id", destination: "/g/:id", permanent: true },
      { source: "/admin", destination: "/dashboard", permanent: true },
      { source: "/admin/:path*", destination: "/dashboard/:path*", permanent: true },
      { source: "/live", destination: "/dashboard/gallery/live", permanent: true },
      { source: "/dashboard/live", destination: "/dashboard/gallery/live", permanent: true },
      // The guides are listed on the help page.
      { source: "/guides", destination: "/help", permanent: false },
      { source: "/id/panduan", destination: "/id/bantuan", permanent: false },
    ];
  },
};

export default nextConfig;

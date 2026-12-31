import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Each language of the website and the app have their own <html>, so a page for unknown addresses can't share one.
  experimental: { globalNotFound: true },
  // Don't advertise the framework, and never ship source maps to the browser:
  // a copied build is minified only, with nothing that maps it back to our source.
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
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

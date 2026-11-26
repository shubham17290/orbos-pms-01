/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // The frontend imports the data layer from ../backend.
    externalDir: true,
    // Tree-shake large icon/component libraries for smaller bundles.
    optimizePackageImports: ['lucide-react', '@radix-ui/react-icons'],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: { unoptimized: true },
  // Disable the X-Powered-By header (tiny perf/privacy win).
  poweredByHeader: false,
  // Compress responses.
  compress: true,
};

module.exports = nextConfig;

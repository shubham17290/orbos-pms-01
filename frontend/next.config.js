/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // The frontend imports the data layer from ../backend.
    externalDir: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: { unoptimized: true },
};

module.exports = nextConfig;

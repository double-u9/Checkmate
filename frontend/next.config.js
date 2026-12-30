// The whole app is static: the engine, the opening book and the photo reader all run in the
// visitor's browser. Set BASE_PATH when it is served from a sub-folder (e.g. GitHub Pages).
const basePath = process.env.BASE_PATH || '';

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  basePath,
  images: { unoptimized: true },
  devIndicators: false,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;

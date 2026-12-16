import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Workspace package shipped as TypeScript source.
  transpilePackages: ['@dopotluck/shared'],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;

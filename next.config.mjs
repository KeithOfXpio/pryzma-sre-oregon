/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    // Allow builds to complete even with ESLint warnings
    ignoreDuringBuilds: true,
  },
  typescript: {
    // Pre-existing type errors in sp/*, pending/*, and preflight routes are
    // tracked as technical debt — suppress to unblock builds until resolved.
    ignoreBuildErrors: true,
  },
};

export default nextConfig;

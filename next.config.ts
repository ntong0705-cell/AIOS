import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    'ink',
    'ink-testing-library',
    'ink-text-input',
    'ink-select-input',
    'ink-spinner',
    'string-width',
    'yoga-layout'
  ],
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@erlangshen/contracts"],
  // `next dev` would write its own AGENTS.md here; the one in the repository root applies
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;

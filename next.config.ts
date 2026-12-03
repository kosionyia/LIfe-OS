import type { NextConfig } from "next";
import { readEnvironment } from "./src/lib/env";

readEnvironment(process.env);

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;

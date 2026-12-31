import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ui-avatars.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
  async headers() {
    return [
      "/reset-password",
      "/verify-email",
      "/dashboard/:path*",
      "/paper/:id/edit",
      "/programs/project-showcase/submissions",
    ].map((source) => ({
      source,
      headers: [{ key: "X-Robots-Tag", value: "noindex" }],
    }));
  },
};

export default nextConfig;

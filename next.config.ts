import type { NextConfig } from "next";

// Imágenes de marca: solo las del Storage del proyecto de Supabase.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

const nextConfig: NextConfig = {
  experimental: {
    // Logo y banner pesan hasta 2 MB; el límite por defecto es 1 MB.
    serverActions: { bodySizeLimit: "3mb" },
  },
  images: {
    remotePatterns: supabaseUrl
      ? [new URL("/storage/v1/object/public/store-assets/**", supabaseUrl)]
      : [],
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

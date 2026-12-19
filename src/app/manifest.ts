import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.name,
    short_name: brand.name,
    start_url: "/today",
    display: "standalone",
    background_color: "#050505",
    theme_color: "#050505",
    icons: [192, 512].map((s) => ({ src: `/icons/${s}`, sizes: `${s}x${s}`, type: "image/png", purpose: "any" })),
  };
}

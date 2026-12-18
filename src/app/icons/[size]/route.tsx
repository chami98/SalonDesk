import { ImageResponse } from "next/og";
import { brand } from "@/config/brand";

export async function GET(_: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size) === 192 ? 192 : 512;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0f766e", color: "white", fontSize: size * 0.55 }}>
        {brand.name[0]}
      </div>
    ),
    { width: size, height: size },
  );
}

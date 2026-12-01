import { ImageResponse } from "next/og";

const SIZES = new Set([96, 180, 192, 512]);

/** Home-screen and notification icons for the installable desk app. Drawn inside the maskable safe zone. */
export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  const unit = size / 512;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0b1210" }}>
        <div style={{ display: "flex", alignItems: "baseline", color: "#eef1f4", fontSize: 170 * unit, fontWeight: 700, letterSpacing: -6 * unit }}>
          UX<span style={{ color: "#c8f04a" }}>4</span>U
        </div>
        <div style={{ position: "absolute", bottom: 118 * unit, width: 72 * unit, height: 12 * unit, borderRadius: 12 * unit, background: "#c8f04a" }} />
      </div>
    ),
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=604800, immutable" } }
  );
}

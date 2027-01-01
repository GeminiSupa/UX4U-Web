import { CameraStation } from "@/components/cam/CameraStation";
import { requireOwner } from "@/lib/auth";
import { signalConfig } from "@/lib/cam/config";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Home Cam: Camera",
  description: "Turn a spare phone or webcam into a live security camera with on-device person detection.",
  path: "/cam",
  noindex: true
});

// Reads signaling settings from the environment at request time.
export const dynamic = "force-dynamic";

export default async function CamPage() {
  await requireOwner("/cam");
  return <CameraStation signal={signalConfig()} />;
}

import "server-only";
import { admin } from "./supabase";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/** Uploads an image to the public "studio" bucket and returns its URL. Empty string when no file was sent. */
export async function storeImage(file: FormDataEntryValue | null, folder: string) {
  if (!(file instanceof File) || file.size === 0) return "";
  if (!ALLOWED.has(file.type)) throw new Error("Use a JPEG, PNG, WebP or GIF image");
  if (file.size > 5 * 1024 * 1024) throw new Error("Image must be under 5 MB");
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" }[file.type] || "jpg";
  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  const supabase = admin();
  const { error } = await supabase.storage.from("studio").upload(path, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type,
    upsert: false
  });
  if (error) throw new Error(error.message);
  return supabase.storage.from("studio").getPublicUrl(path).data.publicUrl;
}

/** Copies a generated remote image into our permanent public bucket. */
export async function storeRemoteImage(url: string, folder: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new Error("Generated image URL must use HTTPS");
  const response = await fetch(parsed, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error("Could not download the generated image");
  const type = (response.headers.get("content-type") || "image/jpeg").split(";")[0];
  if (!ALLOWED.has(type)) throw new Error("The image service returned an unsupported file");
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error("Generated image is too large");
  const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" }[type] || "jpg";
  const path = `${folder}/${crypto.randomUUID()}.${extension}`;
  const supabase = admin();
  const { error } = await supabase.storage.from("studio").upload(path, Buffer.from(bytes), { contentType: type, upsert: false });
  if (error) throw new Error(error.message);
  return supabase.storage.from("studio").getPublicUrl(path).data.publicUrl;
}

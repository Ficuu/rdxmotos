import { readFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";
import { IMAGE_TYPES, resolveUploadPath, type ImageExt } from "@/lib/uploads";

/** Sirve las imágenes subidas desde el panel. Los nombres son aleatorios e inmutables. */
export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path: segments } = await params;
  const file = resolveUploadPath(env().UPLOADS_DIR, segments);
  const ext = file ? (path.extname(file).slice(1) as ImageExt) : null;
  if (!file || !ext || !Object.hasOwn(IMAGE_TYPES, ext)) return new Response("No encontrado", { status: 404 });
  try {
    const data = await readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": IMAGE_TYPES[ext],
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}

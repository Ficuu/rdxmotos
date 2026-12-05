import { randomBytes } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const IMAGE_TYPES = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
} as const;

export type ImageExt = keyof typeof IMAGE_TYPES;

/** Detecta el tipo por el contenido (firma del archivo), no por el nombre ni el Content-Type. */
export function detectImageType(bytes: Uint8Array): ImageExt | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)) return "png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export class UploadError extends Error {}

const SUBDIRS = ["products", "slides", "brands"] as const;
export type UploadSubdir = (typeof SUBDIRS)[number];

/** Resuelve una ruta pública /uploads/... a un archivo dentro de la carpeta de uploads, o null si sale de ella. */
export function resolveUploadPath(uploadsDir: string, segments: string[]): string | null {
  const root = path.resolve(uploadsDir);
  if (segments.some((s) => s === "" || s === "." || s === ".." || s.includes("\0") || s.includes("/") || s.includes("\\"))) {
    return null;
  }
  const full = path.resolve(root, ...segments);
  return full.startsWith(root + path.sep) ? full : null;
}

/** Valida y guarda una imagen. Devuelve la URL pública. */
export async function saveImage(uploadsDir: string, subdir: UploadSubdir, file: File): Promise<string> {
  if (!SUBDIRS.includes(subdir)) throw new UploadError("Carpeta inválida");
  if (file.size === 0) throw new UploadError("El archivo está vacío.");
  if (file.size > MAX_IMAGE_BYTES) throw new UploadError("La imagen supera los 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = detectImageType(bytes);
  if (!ext) throw new UploadError("Formato no soportado. Usá JPG, PNG o WEBP.");

  const name = `${Date.now().toString(36)}-${randomBytes(8).toString("hex")}.${ext}`;
  const dir = path.resolve(uploadsDir, subdir);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), bytes, { flag: "wx" });
  return `/uploads/${subdir}/${name}`;
}

/** Borra el archivo de una URL /uploads/...; ignora URLs externas o inexistentes. */
export async function deleteUpload(uploadsDir: string, url: string): Promise<void> {
  if (!url.startsWith("/uploads/")) return;
  const full = resolveUploadPath(uploadsDir, url.slice("/uploads/".length).split("/"));
  if (!full) return;
  await unlink(full).catch(() => undefined);
}

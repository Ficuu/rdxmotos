import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteUpload, detectImageType, resolveUploadPath, saveImage, UploadError } from "@/lib/uploads";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const WEBP = new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")]);

describe("detectImageType", () => {
  it("reconoce por la firma del contenido", () => {
    expect(detectImageType(PNG)).toBe("png");
    expect(detectImageType(JPG)).toBe("jpg");
    expect(detectImageType(WEBP)).toBe("webp");
  });
  it("rechaza otros formatos aunque se llamen .jpg", () => {
    expect(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("GIF89a......"))).toBeNull();
  });
});

describe("resolveUploadPath", () => {
  const root = "/srv/uploads";
  it("resuelve rutas dentro de la carpeta", () => {
    expect(resolveUploadPath(root, ["products", "a.webp"])).toBe("/srv/uploads/products/a.webp");
  });
  it.each([[[".."]], [["products", "..", "..", "etc", "passwd"]], [["..%2f"].map(decodeURIComponent)], [["a\0.png"]], [["products/a.png"]], [[]]])(
    "bloquea %j",
    (segments) => {
      expect(resolveUploadPath(root, segments)).toBeNull();
    },
  );
});

describe("saveImage", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "uploads-"));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("guarda con nombre aleatorio y la extensión del contenido real", async () => {
    const url = await saveImage(dir, "products", new File([PNG], "foto.jpg", { type: "image/jpeg" }));
    expect(url).toMatch(/^\/uploads\/products\/[a-z0-9]+-[0-9a-f]{16}\.png$/);
    const file = resolveUploadPath(dir, url.slice("/uploads/".length).split("/"))!;
    expect(new Uint8Array(await readFile(file))).toEqual(PNG);
    await deleteUpload(dir, url);
    await expect(readFile(file)).rejects.toThrow();
  });

  it("rechaza archivos que no son imágenes o superan 5 MB", async () => {
    await expect(saveImage(dir, "products", new File(["<html>"], "x.png"))).rejects.toBeInstanceOf(UploadError);
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(PNG);
    await expect(saveImage(dir, "products", new File([big], "x.png"))).rejects.toThrow("5 MB");
  });
});

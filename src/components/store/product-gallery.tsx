"use client";

import Image from "next/image";
import { useState } from "react";
import type { ImageOption } from "@/lib/store/variants";

export function ProductGallery({ images, name, children }: { images: ImageOption[]; name: string; children?: React.ReactNode }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const current = images.find((i) => i.id === selectedId) ?? images[0];
  return (
    <div className="gallery">
      <div className="gallery-main">
        {current ? (
          <Image key={current.id} src={current.url} alt={current.alt || name} fill sizes="(max-width: 900px) 100vw, 560px" priority className="gallery-img" />
        ) : (
          <span className="product-card-noimg">Sin foto</span>
        )}
        {children}
      </div>
      {images.length > 1 && (
        <ul className="gallery-thumbs" aria-label="Fotos del producto">
          {images.map((img, i) => (
            <li key={img.id}>
              <button type="button" onClick={() => setSelectedId(img.id)} aria-label={`Ver foto ${i + 1}`} aria-current={img.id === current?.id || undefined}>
                <Image src={img.url} alt="" width={80} height={80} sizes="80px" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";

import { getImageProps } from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowIcon } from "./icons";

export interface SlideView {
  id: string;
  imageUrl: string;
  mobileImageUrl: string | null;
  alt: string;
  linkUrl: string | null;
}

const INTERVAL_MS = 6000;

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true,
  );
}

function SlideImage({ slide, priority }: { slide: SlideView; priority: boolean }) {
  // El carrusel va dentro del contenedor de la tienda (1280 px con 24 px de margen a cada lado).
  const common = { alt: slide.alt, sizes: "(min-width: 1280px) 1232px, calc(100vw - 32px)", priority };
  const {
    props: { srcSet: desktop, ...rest },
  } = getImageProps({ ...common, src: slide.imageUrl, width: 1920, height: 720 });
  const mobile = slide.mobileImageUrl ? getImageProps({ ...common, src: slide.mobileImageUrl, width: 800, height: 1000 }).props.srcSet : null;
  return (
    <picture>
      {mobile && <source media="(max-width: 600px)" srcSet={mobile} />}
      <source media={mobile ? "(min-width: 601px)" : "all"} srcSet={desktop} />
      <img
        {...rest}
        alt={slide.alt}
        // La primera imagen es el elemento más grande de la home: se pide antes que el resto.
        fetchPriority={priority ? "high" : undefined}
        className="hero-img"
        data-has-mobile={mobile ? "" : undefined}
      />
    </picture>
  );
}

/** Carrusel de la home: avanza solo, se pausa con el mouse o el foco y respeta "reducir movimiento". */
export function HeroCarousel({ slides }: { slides: SlideView[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = useReducedMotion();
  const count = slides.length;
  const autoplay = count > 1 && !paused && !reducedMotion;

  useEffect(() => {
    if (!autoplay) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [autoplay, count]);

  if (count === 0) return null;
  const go = (i: number) => setIndex((i + count) % count);

  return (
    <section
      className="hero"
      aria-roledescription="carrusel"
      aria-label="Novedades"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="hero-track" aria-live={autoplay ? "off" : "polite"}>
        {slides.map((s, i) => {
          const image = <SlideImage slide={s} priority={i === 0} />;
          return (
            <div
              key={s.id}
              className="hero-slide"
              role="group"
              aria-roledescription="diapositiva"
              aria-label={`${i + 1} de ${count}`}
              hidden={i !== index}
            >
              {s.linkUrl ? (
                <Link href={s.linkUrl} tabIndex={i === index ? 0 : -1}>
                  {image}
                </Link>
              ) : (
                image
              )}
            </div>
          );
        })}
      </div>
      {count > 1 && (
        <>
          <button type="button" className="hero-arrow hero-prev" onClick={() => go(index - 1)} aria-label="Anterior">
            <ArrowIcon direction="left" />
          </button>
          <button type="button" className="hero-arrow hero-next" onClick={() => go(index + 1)} aria-label="Siguiente">
            <ArrowIcon />
          </button>
          <div className="hero-dots">
            {slides.map((s, i) => (
              <button key={s.id} type="button" aria-label={`Ir a la diapositiva ${i + 1}`} aria-current={i === index || undefined} onClick={() => go(i)} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

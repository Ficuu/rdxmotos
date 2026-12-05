"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Cierra el menú de celular al navegar (el <details> queda abierto entre páginas si no). */
export function MobileMenuCloser() {
  const pathname = usePathname();
  useEffect(() => {
    document.getElementById("mobile-menu")?.removeAttribute("open");
  }, [pathname]);
  return null;
}

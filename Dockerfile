# syntax=docker/dockerfile:1
# Imagen de producción: Next.js standalone, sin root.
# Targets:
#   runner (por defecto): la app.
#   tools: migraciones y seed (`prisma migrate deploy` y `prisma db seed`), se corre una vez por despliegue.
#   demo: carga datos de demostración en una base vacía (solo para probar; ver el perfil "demo" del compose).
#   importar: importa el catálogo desde la planilla de Tiendanube (ver el perfil "importar" del compose).

# node:22.23.5-alpine
ARG NODE_IMAGE=node:22-alpine@sha256:4e5e4d771c83a7427bf92fa7706b43a3bb0e0374ff2583319a4af2e46e05e694

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# postinstall corre `prisma generate`, que no necesita la base.
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM deps AS tools
ENV NODE_ENV=production
USER node
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed"]

# Base de los scripts que usan el código de la app (datos de demostración e importación del catálogo).
FROM deps AS scripts
ENV NODE_ENV=production \
    UPLOADS_DIR=/app/uploads
COPY tsconfig.json ./
COPY src ./src
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node

FROM scripts AS demo
CMD ["npx", "tsx", "prisma/demo.ts"]

FROM scripts AS importar
ENTRYPOINT ["npx", "tsx", "prisma/import-catalog.ts"]

FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    UPLOADS_DIR=/app/uploads
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Carpetas con escritura (el resto del contenedor corre de solo lectura): imágenes subidas y caché de imágenes.
RUN mkdir -p /app/uploads /app/.next/cache && chown node:node /app/uploads /app/.next/cache
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "server.js"]

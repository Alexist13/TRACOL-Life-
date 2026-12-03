# --- 1. Construction de l'interface (SvelteKit statique) ---
FROM node:22-alpine AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
ARG BUILD_ID=dev
ENV BUILD_ID=$BUILD_ID
RUN npm run build

# --- 2. Image finale : PocketBase + migrations + hooks + interface ---
FROM alpine:3.22
ARG PB_VERSION=0.40.6
ARG TARGETARCH=amd64
RUN apk add --no-cache ca-certificates tzdata \
    && wget -q -O /tmp/pb.zip "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" \
    && mkdir -p /pb && unzip -q /tmp/pb.zip pocketbase -d /pb \
    && rm /tmp/pb.zip

COPY server/pb_migrations /pb/pb_migrations
COPY server/pb_hooks /pb/pb_hooks
COPY --from=web /web/build /pb/pb_public
# Script d'installation, lancé depuis le NAS :
#   docker run --rm --entrypoint cat <image> /installer/install.sh | sh
COPY deploy /installer
ARG BUILD_ID=dev
ENV BUILD_ID=$BUILD_ID TZ=Europe/Paris

EXPOSE 8090
VOLUME /pb/pb_data
HEALTHCHECK --interval=60s --timeout=5s CMD wget -q -O /dev/null http://127.0.0.1:8090/api/health || exit 1

CMD ["/pb/pocketbase", "serve", "--http=0.0.0.0:8090", "--dir=/pb/pb_data", "--migrationsDir=/pb/pb_migrations", "--hooksDir=/pb/pb_hooks", "--publicDir=/pb/pb_public", "--automigrate=false"]

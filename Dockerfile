# Port web dashboard image (FE-115): builds the app, then serves it with NGINX.
#   docker build -t atlantech-web .
#   docker run -p 8080:80 -e API_UPSTREAM=http://host.docker.internal:8000 \
#     --add-host=host.docker.internal:host-gateway atlantech-web
# Change settings without a rebuild by mounting a config.json over /usr/share/nginx/html/config.json.

FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && cd dist && find . -type f ! -name SHA256SUMS -exec sha256sum {} + | sort -k2 > SHA256SUMS

FROM nginx:1.27-alpine
# Where the Port API listens, as seen from this container.
ENV API_UPSTREAM=http://host.docker.internal:8000
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1/config.json >/dev/null || exit 1

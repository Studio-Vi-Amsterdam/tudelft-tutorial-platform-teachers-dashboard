FROM caddy:alpine

# Changes weekly in CI so cached layers pick up Alpine security updates
ARG APK_CACHE_BUST
RUN apk upgrade --no-cache

EXPOSE 80

COPY ./build /usr/share/caddy
COPY ./deploy/Caddyfile /etc/caddy/Caddyfile

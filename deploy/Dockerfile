FROM nginx:alpine

# Changes weekly in CI so cached layers pick up Alpine security updates
ARG APK_CACHE_BUST
RUN apk upgrade --no-cache

EXPOSE 80

COPY ./deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY ./build /usr/share/nginx/html

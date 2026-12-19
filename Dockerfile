# Imagen de producción/local: nginx sirviendo los archivos estáticos de site/
# exactamente como GitHub Pages (bajo /secret-santa/).
FROM nginx:1.28-alpine

LABEL org.opencontainers.image.title="Secret Santa" \
      org.opencontainers.image.description="Amigo invisible sin registro, sin servidor y sin chusmas." \
      org.opencontainers.image.source="https://github.com/RamiroAbadie/secret-santa" \
      org.opencontainers.image.licenses="MIT"

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY site/ /usr/share/nginx/html/secret-santa/

EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=3s --retries=10 \
  CMD wget -qO- http://127.0.0.1:8080/secret-santa/ >/dev/null || exit 1

FROM node:26.15.1-alpine3.25@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Cloud Run source deploys are staging-safe by default. A future production
# image must opt in explicitly with --build-arg BUILD_MODE=production.
ARG BUILD_MODE=staging
RUN case "$BUILD_MODE" in production|staging|prod-staging) ;; *) echo "Unsupported BUILD_MODE: $BUILD_MODE" >&2; exit 1 ;; esac \
    && npm run build -- --mode "$BUILD_MODE" \
    && node scripts/csp-hash.mjs

FROM nginx:1.31.11-alpine@sha256:05bbdd396baa23e1a0d84ea5d8794b5fc2ff3f1039570159041fd859d7fec96e

ARG BUILD_MODE=staging

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/.env.${BUILD_MODE} /tmp/build.env

# Keep crawler blocking on staging images only. Production builds must remain
# indexable when this image becomes the production deployment path.
#
# The CSP origins come from the same .env file Vite built the bundle from, so the
# header cannot allow a different functions origin than the bundle calls, or block
# Analytics in a build that starts it. The App Check origins (reCAPTCHA and the token
# endpoint) follow the same rule: allowed only when the env file sets VITE_APPCHECK_SITE_KEY.
RUN case "$BUILD_MODE" in \
      staging|prod-staging) ;; \
      production) sed -i '/X-Robots-Tag/d' /etc/nginx/conf.d/default.conf ;; \
      *) echo "Unsupported BUILD_MODE: $BUILD_MODE" >&2; exit 1 ;; \
    esac \
    && functions_origin="$(sed -n 's#^VITE_PORTAL_FUNCTIONS_BASE_URL=\(https://[^/]*\).*#\1#p' /tmp/build.env)" \
    && if [ -z "$functions_origin" ]; then echo "No https VITE_PORTAL_FUNCTIONS_BASE_URL in .env.$BUILD_MODE" >&2; exit 1; fi \
    && if grep -q '^VITE_FIREBASE_MEASUREMENT_ID=.' /tmp/build.env; then \
         analytics_script='https://www.googletagmanager.com'; \
         analytics_connect='https://firebase.googleapis.com https://firebaseinstallations.googleapis.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com'; \
         analytics_img='https://*.google-analytics.com https://*.googletagmanager.com'; \
       else \
         analytics_script=''; analytics_connect=''; analytics_img=''; \
       fi \
    && if grep -q '^VITE_APPCHECK_SITE_KEY=.' /tmp/build.env; then \
         appcheck_script='https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/'; \
         appcheck_frame='https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/'; \
         appcheck_connect='https://content-firebaseappcheck.googleapis.com https://www.google.com/recaptcha/'; \
       else \
         appcheck_script=''; appcheck_frame=''; appcheck_connect=''; \
       fi \
    && rm /tmp/build.env \
    && sed -i \
         -e "/Content-Security-Policy/ s# FUNCTIONS_ORIGIN# $functions_origin#" \
         -e "/Content-Security-Policy/ s# ANALYTICS_SCRIPT_SRC#${analytics_script:+ $analytics_script}#" \
         -e "/Content-Security-Policy/ s# ANALYTICS_CONNECT_SRC#${analytics_connect:+ $analytics_connect}#" \
         -e "/Content-Security-Policy/ s# ANALYTICS_IMG_SRC#${analytics_img:+ $analytics_img}#" \
         -e "/Content-Security-Policy/ s# APPCHECK_SCRIPT_SRC#${appcheck_script:+ $appcheck_script}#" \
         -e "/Content-Security-Policy/ s# APPCHECK_FRAME_SRC#${appcheck_frame:+ $appcheck_frame}#" \
         -e "/Content-Security-Policy/ s# APPCHECK_CONNECT_SRC#${appcheck_connect:+ $appcheck_connect}#" \
         /etc/nginx/security-headers.conf \
    && if grep -v '^#' /etc/nginx/security-headers.conf | grep -qE 'FUNCTIONS_ORIGIN|ANALYTICS_|APPCHECK_'; then echo "Unfilled CSP placeholder" >&2; exit 1; fi \
    && nginx -t

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]

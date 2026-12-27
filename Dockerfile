# Local preview of the same Worker used in production. workerd needs glibc.
FROM node:24.24.0-bookworm-slim
ENV NEXT_TELEMETRY_DISABLED=1 WRANGLER_SEND_METRICS=false
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates fontconfig fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@11.10.0 \
    && mkdir /app && chown node:node /app
WORKDIR /app
USER node
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY --chown=node:node . .
RUN pnpm run worker:verify
EXPOSE 3000
CMD ["sh", "-c", "pnpm exec wrangler d1 migrations apply DB --local --force && exec pnpm exec opennextjs-cloudflare preview -- --local --ip 0.0.0.0 --port 3000 --show-interactive-dev-session=false"]

# syntax=docker/dockerfile:1
# Imagem de produção (Coolify). Next em modo standalone + scripts de servidor em dist/.

FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH TZ=America/Sao_Paulo
RUN corepack enable && apk add --no-cache tzdata
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 MIGRATIONS_DIR=/app/migrations
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
# O standalone não leva public/ (service worker, manifesto e ícones da captação em campo).
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/dist ./dist
COPY --from=build --chown=app:app /app/scripts/iniciar.sh ./iniciar.sh
COPY --from=build --chown=app:app /app/src/db/migrations ./migrations
# Dependências que os scripts de dist/ usam e o standalone não traz.
COPY --from=deps --chown=app:app /app/node_modules ./node_modules
USER app
EXPOSE 3000
# O Coolify usa para saber se o app subiu (/entrar responde sem login).
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 CMD wget -qO /dev/null http://127.0.0.1:3000/entrar || exit 1
# Aplica migrations pendentes, sobe o worker do pg-boss e o Next.
CMD ["sh", "./iniciar.sh"]

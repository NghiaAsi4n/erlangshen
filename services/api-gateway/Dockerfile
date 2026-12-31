FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts ./packages/contracts
COPY services/api-gateway ./services/api-gateway
# TypeScript is a dependency of the workspace root, so the root has to be included here
RUN npm ci --include-workspace-root --workspace=@erlangshen/contracts --workspace=@erlangshen/api-gateway
RUN npm run build --workspace=@erlangshen/contracts && npm run build --workspace=@erlangshen/api-gateway

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/contracts/package.json ./packages/contracts/
COPY services/api-gateway/package.json ./services/api-gateway/
# Package managers are only needed for this step, and their bundled dependencies get CVEs too
RUN npm ci --omit=dev --workspace=@erlangshen/contracts --workspace=@erlangshen/api-gateway \
  && rm -rf /root/.npm /usr/local/lib/node_modules /opt/yarn-* \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
COPY --from=build /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /app/services/api-gateway/dist ./services/api-gateway/dist
USER node
EXPOSE 8080
CMD ["node", "services/api-gateway/dist/index.js"]

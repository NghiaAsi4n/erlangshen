FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts ./packages/contracts
COPY services/auth-service ./services/auth-service
# TypeScript is a dependency of the workspace root, so the root has to be included here
RUN npm ci --include-workspace-root --workspace=@erlangshen/contracts --workspace=@erlangshen/auth-service
RUN npm run build --workspace=@erlangshen/contracts && npm run build --workspace=@erlangshen/auth-service

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/contracts/package.json ./packages/contracts/
COPY services/auth-service/package.json ./services/auth-service/
RUN npm ci --omit=dev --workspace=@erlangshen/contracts --workspace=@erlangshen/auth-service && npm cache clean --force
COPY --from=build /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /app/services/auth-service/dist ./services/auth-service/dist
USER node
EXPOSE 8081
CMD ["node", "services/auth-service/dist/index.js"]

FROM node:22-alpine
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages/contracts ./packages/contracts
COPY services/catalog-service ./services/catalog-service
RUN npm install --workspace=@erlangshen/contracts --workspace=@erlangshen/catalog-service
RUN npm run build --workspace=@erlangshen/contracts && npm run build --workspace=@erlangshen/catalog-service
USER node
EXPOSE 8083
CMD ["node", "services/catalog-service/dist/index.js"]

FROM node:22-alpine
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages/contracts ./packages/contracts
COPY services/api-gateway ./services/api-gateway
RUN npm install --workspace=@erlangshen/contracts --workspace=@erlangshen/api-gateway
RUN npm run build --workspace=@erlangshen/contracts && npm run build --workspace=@erlangshen/api-gateway
USER node
EXPOSE 8080
CMD ["node", "services/api-gateway/dist/index.js"]

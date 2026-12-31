FROM node:22-alpine
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages/contracts ./packages/contracts
COPY services/license-service ./services/license-service
RUN npm install --workspace=@erlangshen/contracts --workspace=@erlangshen/license-service
RUN npm run build --workspace=@erlangshen/contracts && npm run build --workspace=@erlangshen/license-service
USER node
EXPOSE 8082
CMD ["node", "services/license-service/dist/index.js"]

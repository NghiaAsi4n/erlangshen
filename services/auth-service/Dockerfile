FROM node:22-alpine
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages/contracts ./packages/contracts
COPY services/auth-service ./services/auth-service
RUN npm install --workspace=@erlangshen/contracts --workspace=@erlangshen/auth-service
RUN npm run build --workspace=@erlangshen/contracts && npm run build --workspace=@erlangshen/auth-service
USER node
EXPOSE 8081
CMD ["node", "services/auth-service/dist/index.js"]

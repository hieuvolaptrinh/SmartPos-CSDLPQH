FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    APP_HOST=0.0.0.0 \
    APP_PORT=8081 \
    TZ=Asia/Ho_Chi_Minh
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --chown=node:node src ./src
RUN mkdir -p /app/logs && chown node:node /app/logs
USER node
EXPOSE 8081
CMD ["node", "src/server.js"]

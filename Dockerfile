FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV HOST=0.0.0.0

COPY package.json ./
COPY server.mjs ./
COPY lib ./lib
COPY public ./public

EXPOSE 4173

CMD ["node", "server.mjs"]

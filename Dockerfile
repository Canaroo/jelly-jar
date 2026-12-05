# Jelly Jar room server (Render, Fly.io, Railway and others). The game itself is on GitHub Pages:
# everything except /ws and /health redirects to WEB_URL. To serve the game from here too, drop
# WEB_URL and add `RUN npm run build` plus a copy of packages/client/dist.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/protocol/package.json packages/protocol/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
RUN npm ci
COPY . .

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 WEB_URL=https://canaroo.github.io/jelly-jar/
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/packages/protocol packages/protocol
COPY --from=build /app/packages/server packages/server
COPY --from=build /app/node_modules node_modules
EXPOSE 8080
CMD ["node", "packages/server/src/main.ts"]

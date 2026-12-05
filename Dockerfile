# Jelly Jar: the web app and the room server on one port. Works on Render, Fly.io, Railway and others.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/protocol/package.json packages/protocol/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/packages/protocol packages/protocol
COPY --from=build /app/packages/server packages/server
COPY --from=build /app/packages/client/dist packages/client/dist
COPY --from=build /app/node_modules node_modules
EXPOSE 8080
CMD ["node", "packages/server/src/main.ts"]

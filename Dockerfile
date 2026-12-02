# Builds the Voxell Forge MCP server for container runtimes (Glama introspection, OCI distribution).
# Starts immediately with zero FORGE_API_KEY: keyless X-Ray audits, bake-offs, public Spaces, and
# model/space discovery work out of the box without credentials.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci
COPY src ./src
COPY test ./test
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json server.json ./
COPY --from=build /app/dist/src ./dist/src
ENTRYPOINT ["node", "dist/src/cli.js"]

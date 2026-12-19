# Builds the Voxell Forge MCP server for container runtimes (Glama introspection, OCI distribution).
# Starts immediately with zero FORGE_API_KEY: keyless X-Ray audits, primary-source Spaces, and
# library discovery work out of the box without credentials.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci
COPY src ./src
COPY test ./test
RUN npm run build

FROM node:22-alpine
LABEL org.opencontainers.image.title="forge-mcp" \
      org.opencontainers.image.description="Model Context Protocol (MCP) server for Voxell Forge: cited retrieval over SEC EDGAR, USPTO patents, NASA reports, Spaces, and Contradiction X-Ray (https://voxell.ai/mcp/)" \
      org.opencontainers.image.url="https://voxell.ai/mcp/" \
      org.opencontainers.image.documentation="https://voxell.ai/mcp/codex-claude-cursor-setup/" \
      org.opencontainers.image.source="https://github.com/VoxellInc/forge-mcp" \
      org.opencontainers.image.version="0.3.1" \
      org.opencontainers.image.licenses="MIT"
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json README.md LICENSE glama.json server.json ./
COPY --from=build /app/dist/src ./dist/src
USER node
ENTRYPOINT ["node", "/app/dist/src/cli.js"]

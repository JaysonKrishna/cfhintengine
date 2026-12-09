# Build from the repository root:  docker build -f server/Dockerfile .
# (the API needs ../judge/runner.js, which lives outside server/)
FROM node:20-slim

# Docker CLI only (no daemon): the judge talks to the host daemon through the mounted socket
COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker

WORKDIR /usr/src/app/server

COPY server/package*.json ./
RUN npm ci --omit=dev

COPY server/ ./
COPY judge/runner.js /usr/src/app/judge/runner.js

EXPOSE 5050
ENV NODE_ENV=production
ENV PORT=5050

CMD ["node", "server.js"]

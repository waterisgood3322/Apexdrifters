FROM node:22-alpine
WORKDIR /srv/apex
COPY --chown=node:node ["server.mjs", "package.json", "launch.mjs", "host-kit.mjs", "launcher-download.mjs", "README.md", "PUBLIC-SERVER.md", "render.yaml", "Dockerfile", "Start Multiplayer.cmd", "Start Multiplayer.command", "Start Multiplayer.sh", "./"]
COPY --chown=node:node public ./public
COPY --chown=node:node test ./test
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.mjs"]

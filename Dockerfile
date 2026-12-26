FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33
WORKDIR /app
LABEL app=enclave
RUN mkdir /data /backup && chown node:node /data /backup /app
COPY --chown=node:node package.json package-lock.json ./
USER node
RUN npm ci --omit=dev
COPY --chown=node:node *.js ./
COPY --chown=node:node public ./public
ENV DB_PATH=/data/baithak.db PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]

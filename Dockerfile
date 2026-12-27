FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400
WORKDIR /app
LABEL app=enclave
RUN mkdir /data /backup && chown node:node /data /backup /app
COPY --chown=node:node package.json package-lock.json ./
USER node
RUN npm ci --omit=dev
COPY --chown=node:node *.js ./
COPY --chown=node:node mail ./mail
COPY --chown=node:node public ./public
ENV DB_PATH=/data/baithak.db PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]

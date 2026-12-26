FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400
WORKDIR /app
LABEL app=enclave
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY *.js ./
COPY public ./public
RUN mkdir /data /backup && chown node:node /data /backup
USER node
ENV DB_PATH=/data/baithak.db PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]

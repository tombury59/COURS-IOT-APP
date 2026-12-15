FROM node:22-alpine

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src

# Run as the unprivileged "node" user provided by the image.
USER node
CMD ["node", "src/index.js"]

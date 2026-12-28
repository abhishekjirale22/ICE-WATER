FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY public ./public
ENV PORT=3000 DB=/data/icewater.db TRUST_PROXY=1
RUN mkdir -p /data
EXPOSE 3000
CMD ["npm","start"]

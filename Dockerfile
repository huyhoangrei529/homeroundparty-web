FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js tower-playback.js google-auth.js moderation.js cinema-playback.js cinema-effects.js oxygen-equipment.js icu-system.js chat-filter.js gemini-moderation.js hls-metadata.js event-equipment.js shop.js ./
COPY public ./public
RUN mkdir -p data
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]

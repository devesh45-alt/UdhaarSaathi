FROM node:22-alpine
WORKDIR /app
COPY package.json server.js notifications.js ./
COPY public ./public
RUN mkdir -p /app/data && chown -R node:node /app
USER node
ENV PORT=3000 HOST=0.0.0.0 DATA_FILE=/app/data/store.json
EXPOSE 3000
CMD ["node", "server.js"]

FROM node:24-alpine
WORKDIR /app
COPY webapp/package*.json webapp/
RUN cd webapp && npm ci --omit=dev
COPY webapp webapp
COPY dashboard/simulator.js dashboard/simulator.js
RUN mkdir -p webapp/data && chown node:node webapp/data
USER node
ENV HOST=0.0.0.0
EXPOSE 3000 1883
CMD ["node", "webapp/server/server.js"]

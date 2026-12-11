FROM node:22-slim
WORKDIR /hub
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

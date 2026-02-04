FROM node:18 AS deps

WORKDIR /app
COPY package.json ./
COPY package-lock.json ./

RUN npm ci --only=production

FROM node:18 AS runner

WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

EXPOSE 3000
CMD ["npm", "start"]
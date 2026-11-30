# Build stage
FROM node:22-alpine AS builder

WORKDIR /app

RUN apk add --no-cache openssl

# Copy package descriptors and prisma schema
COPY package*.json ./
COPY prisma ./prisma/

# Install dependencies including dev dependencies needed for build
RUN npm ci

# Generate Prisma client
RUN npx prisma generate

# Copy application source code and tsconfig
COPY tsconfig.json ./
COPY src ./src/

# Compile TypeScript
RUN npm run build

# Production stage
FROM node:22-alpine AS runner

WORKDIR /app

RUN apk add --no-cache openssl

ENV NODE_ENV=production

# Copy package files
COPY package*.json ./

# Install production dependencies only (prisma is in dependencies so local prisma CLI 5.22.0 is used)
RUN npm ci --omit=dev

# Copy prisma schema & migrations
COPY prisma ./prisma/

# Copy the generated Prisma client from builder
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma/client ./node_modules/@prisma/client

# Copy compiled JavaScript code from builder
COPY --from=builder /app/dist ./dist/

# Create uploads directory
RUN mkdir -p /app/uploads && chown -R node:node /app

USER node

EXPOSE 4000

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]

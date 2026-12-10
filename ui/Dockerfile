# Build stage
FROM node:22.24.0-alpine AS builder

WORKDIR /app

# Copy package files and lockfile. package-lock.json is the lockfile Vercel
# installs from, so the image, CI and Vercel all resolve the same tree.
COPY package.json package-lock.json ./

# Install dependencies exactly as locked
RUN npm ci

# Copy source code
COPY . .

# Build the application
# Environment variables will be baked into the build. These are the
# variables the UI reads (src/lib/db.ts, App.tsx, lib/simulation.ts); unset
# ones fall back to the defaults in the source.
ARG VITE_API_URL
ARG VITE_RPC_URL
ARG VITE_SIMULATOR_API_URL
ENV VITE_API_URL=$VITE_API_URL \
    VITE_RPC_URL=$VITE_RPC_URL \
    VITE_SIMULATOR_API_URL=$VITE_SIMULATOR_API_URL

RUN npm run build

# Production stage - serve with nginx
FROM nginx:alpine

# Copy built assets from builder
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port 80
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost/ || exit 1

CMD ["nginx", "-g", "daemon off;"]

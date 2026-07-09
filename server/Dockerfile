FROM node:20-slim

# Install system dependencies needed for Node packages (if any)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /usr/src/app

# Copy dependency specifications and install production dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy application source code
COPY . .

# Expose Express server port
EXPOSE 5050

# Set environment variables defaults
ENV NODE_ENV=production
ENV PORT=5050

# Run the server
CMD ["node", "server.js"]

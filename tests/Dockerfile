FROM mcr.microsoft.com/playwright:v1.66.1-noble
WORKDIR /app
ENV HOME=/tmp
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY playwright.config.js ./
COPY site ./site
COPY tests ./tests
CMD ["npm", "test"]

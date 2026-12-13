FROM node:20-bookworm-slim

ENV NODE_ENV=production
ENV PORT=8080

# اسٹیکرز اور میڈیا کنورژن کے لیے ffmpeg اور ضروری سسٹم پیکجز انسٹال کریں
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    ca-certificates \
    tzdata \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# پہلے package.json (اور موجود ہو تو package-lock.json) کاپی کر کے ڈیپینڈنسیز انسٹال کریں
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

# باقی پروجیکٹ فائلز کاپی کریں
COPY . .

# سیشنز اور ٹمپریری فولڈرز یقینی بنائیں
RUN mkdir -p /app/sessions /tmp/shahzad-007-media

EXPOSE 8080

CMD ["npm", "start"]

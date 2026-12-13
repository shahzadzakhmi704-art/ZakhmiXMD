FROM node:20-bookworm-slim

ENV NODE_ENV=production
ENV PORT=8080
ENV TZ=Asia/Karachi

# اسٹیکرز، آڈیو کنورژن اور yt-dlp کے لیے ضروری سسٹم پیکجز انسٹال کریں
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    python3-pip \
    ca-certificates \
    tzdata \
    && rm -rf /var/lib/apt/lists/*

# yt-dlp انسٹال اور اپڈیٹ رکھیں
RUN python3 -m pip install --no-cache-dir --break-system-packages -U yt-dlp

WORKDIR /app

# پہلے package.json (اور موجود ہو تو package-lock.json) کاپی کر کے ڈیپینڈنسیز انسٹال کریں
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

# باقی پروجیکٹ فائلز کاپی کریں
COPY . .

# سیشنز اور ٹمپریری فولڈرز یقینی بنائیں
RUN mkdir -p /app/sessions /tmp/shahzad-007-media /tmp/shahzad-007-yt

EXPOSE 8080

CMD ["npm", "start"]

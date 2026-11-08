FROM python:3.12-slim

WORKDIR /app

# System dependencies: Pillow (image processing) + asyncpg (PostgreSQL)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libjpeg62-turbo \
    zlib1g \
    libpq5 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy application code (Dockerfile sits in backend/; .dockerignore excludes
# .env, venv, __pycache__, tests, etc.)
COPY . .

# Fly.io expects the app to listen on 0.0.0.0:8080
EXPOSE 8080

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]

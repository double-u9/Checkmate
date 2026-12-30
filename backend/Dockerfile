# Built from the repository root, because the openings table is shared with the web app.
FROM python:3.13-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends stockfish \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/app app
COPY backend/ml/weights/squares.bin ml/weights/squares.bin
COPY frontend/public/data/openings.json data/openings.json

RUN useradd --create-home checkmate && mkdir /data && chown checkmate /data
USER checkmate
ENV DATABASE_URL=sqlite+aiosqlite:////data/checkmate.db

EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

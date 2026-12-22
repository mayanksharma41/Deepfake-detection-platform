FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    LIGHTWEIGHT_SCANNER=true \
    OPENBLAS_NUM_THREADS=1 \
    INTERNAL_REPORT_DIR=/data/internal-reports

WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg libgomp1 libsndfile1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 appuser \
    && install -d -o appuser -g appuser /data

COPY requirements.txt ./
RUN grep -E '^(fastapi|uvicorn|python-dotenv|pydantic|httpx|sqlalchemy|asyncpg|python-jose|passlib|argon2-cffi|python-multipart|reportlab|jinja2|qrcode|Pillow|opencv-python-headless|numpy)(\[|[[:space:]<=>-]|$)' requirements.txt > /tmp/requirements-light.txt \
    && pip install --no-cache-dir -r /tmp/requirements-light.txt

COPY main.py ./
COPY app ./app
COPY templates ./templates

USER appuser
WORKDIR /data
EXPOSE 8000
CMD ["sh", "-c", "exec uvicorn main:app --app-dir /app --host 0.0.0.0 --port \"${PORT:-8000}\""]

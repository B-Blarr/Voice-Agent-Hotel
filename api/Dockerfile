# The Django REST API of the team area, served by Gunicorn.
# Built and started by server/compose.yaml next to PostgreSQL and n8n.
FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Not as root: a hole in the app would not give root inside the container.
RUN useradd --system --no-create-home app
USER app

EXPOSE 8000

# The control socket of Gunicorn 27 would live in the home directory, which
# the user app has none of. The container is controlled through Docker instead.
CMD ["gunicorn", "core.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "2", "--access-logfile", "-", "--no-control-socket"]

# The MCP server over HTTP, for the assistant on the portfolio.
# Built and started by server/compose.yaml next to PostgreSQL and the team area API.
FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Not as root: a hole in the server would not give root inside the container.
RUN useradd --system --no-create-home app
USER app

EXPOSE 8004

CMD ["uvicorn", "http_app:create_app", "--factory", "--host", "0.0.0.0", "--port", "8004", "--no-server-header"]

"""Database access for the MCP server, always as the read-only role hotel_mcp."""

import os
from pathlib import Path
from typing import Any, LiteralString

import psycopg
from dotenv import load_dotenv
from psycopg.rows import DictRow, dict_row

# .env for the local database, live.env for the server through the SSH tunnel.
load_dotenv(Path(__file__).with_name(os.getenv("MCP_ENV_FILE", ".env")))


class DatabaseUnavailable(Exception):
    """The database cannot be used; the message says why in words the model can pass on."""


def setting(name: str) -> str:
    """Read a required setting, or explain which one is missing."""
    value = os.getenv(name)
    if not value:
        raise DatabaseUnavailable(f"{name} is not set, see mcp_server/.env.example.")
    return value


def fetch_all(query: LiteralString, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Run one query in a read-only transaction and return its rows as dictionaries."""
    try:
        with psycopg.Connection[DictRow].connect(
            host=setting("MCP_DB_HOST"),
            port=int(setting("MCP_DB_PORT")),
            dbname=os.getenv("MCP_DB_NAME", "hotel"),
            user=os.getenv("MCP_DB_USER", "hotel_mcp"),
            password=setting("MCP_DB_PASSWORD"),
            connect_timeout=5,
            # Times in the hotel's time zone, and a second lock against writing
            # on top of the rights of hotel_mcp.
            options="-c TimeZone=Europe/Berlin -c default_transaction_read_only=on",
            row_factory=dict_row,
        ) as connection:
            return connection.execute(query, params).fetchall()
    except psycopg.OperationalError as error:
        raise DatabaseUnavailable(
            "The hotel database cannot be reached. Is the SSH tunnel to the server open?"
        ) from error

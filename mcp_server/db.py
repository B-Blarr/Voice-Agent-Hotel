"""Database access for the MCP server, always as the read-only role hotel_mcp."""

import os
from pathlib import Path
from typing import Any, LiteralString

import psycopg
from dotenv import load_dotenv
from psycopg.rows import dict_row

load_dotenv(Path(__file__).with_name(".env"))


class DatabaseUnavailable(Exception):
    """The database cannot be reached, usually because the SSH tunnel is closed."""


def fetch_all(query: LiteralString, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Run one query in a read-only transaction and return its rows as dictionaries."""
    try:
        with psycopg.connect(
            host=os.environ["MCP_DB_HOST"],
            port=int(os.environ["MCP_DB_PORT"]),
            dbname=os.getenv("MCP_DB_NAME", "hotel"),
            user=os.getenv("MCP_DB_USER", "hotel_mcp"),
            password=os.environ["MCP_DB_PASSWORD"],
            connect_timeout=5,
            # Times in the hotel's time zone, and a second lock against writing
            # on top of the rights of hotel_mcp.
            options="-c TimeZone=Europe/Berlin -c default_transaction_read_only=on",
            row_factory=dict_row,
        ) as connection:
            return connection.execute(query, params).fetchall()
    except psycopg.OperationalError as error:
        raise DatabaseUnavailable(str(error)) from error

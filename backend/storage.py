import os
import socket
import sqlite3
import sys
import tempfile
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse


class MailboxConflictError(Exception):
    def __init__(self, email: str, expires_at: float) -> None:
        self.email = email
        self.expires_at = expires_at
        super().__init__(f"Mailbox already active: {email}")


def _default_sqlite_path() -> str:
    env_path = os.getenv("ARCMAIL_DB_PATH", "").strip()
    if env_path:
        return env_path
    local_dir = Path(__file__).resolve().parent.parent / "data"
    try:
        local_dir.mkdir(parents=True, exist_ok=True)
        probe = local_dir / ".write_test"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
        return str(local_dir / "arcmail.db")
    except Exception:
        return str(Path(tempfile.gettempdir()) / "arcmail.db")


class MailboxStore:
    def __init__(self, db_path: Optional[str] = None, database_url: Optional[str] = None) -> None:
        self._lock = threading.RLock()
        raw_url = (database_url if database_url is not None else os.getenv("DATABASE_URL", "")).strip()
        if raw_url.startswith("postgres://"):
            raw_url = "postgresql://" + raw_url[len("postgres://") :]
        self._database_url = raw_url
        self._use_postgres = raw_url.startswith("postgresql://")
        # A Vercel instance must never acknowledge delivery to a private
        # temporary database when production is configured for shared storage.
        require_postgres = os.getenv("VERCEL") == "1" and database_url is None and bool(raw_url)
        if require_postgres and not self._use_postgres:
            raise ValueError("DATABASE_URL must be a PostgreSQL connection URL")
        self._pg_fallback = False
        self._sqlite_path = db_path or _default_sqlite_path()
        self._sqlite_conn: Optional[sqlite3.Connection] = None
        self._pg_conn: Any = None
        self._last_purge = 0.0
        try:
            self._init_schema()
        except Exception as exc:
            if not self._use_postgres or require_postgres:
                raise
            print(f"[ArcMail] PostgreSQL unavailable ({exc}); falling back to SQLite.", file=sys.stderr)
            self._use_postgres = False
            self._pg_fallback = True
            self._pg_conn = None
            self._init_schema()

    @property
    def backend_name(self) -> str:
        if self._use_postgres:
            return "postgres"
        return "sqlite (postgres-fallback)" if self._pg_fallback else "sqlite"

    def _connect_postgres(self) -> Any:
        import psycopg
        from psycopg.rows import dict_row

        kwargs: Dict[str, Any] = {
            "autocommit": True,
            "row_factory": dict_row,
            "connect_timeout": 5,
            "prepare_threshold": None,
        }
        try:
            parsed = urlparse(self._database_url)
            if parsed.hostname:
                port = parsed.port or 5432
                addrs = socket.getaddrinfo(parsed.hostname, port, socket.AF_INET, socket.SOCK_STREAM)
                if addrs:
                    kwargs["hostaddr"] = addrs[0][4][0]
        except Exception:
            pass
        return psycopg.connect(self._database_url, **kwargs)

    def _get_conn(self) -> Any:
        if self._use_postgres:
            if self._pg_conn is None or getattr(self._pg_conn, "closed", True):
                self._pg_conn = self._connect_postgres()
            return self._pg_conn

        if self._sqlite_conn is None:
            Path(self._sqlite_path).parent.mkdir(parents=True, exist_ok=True)
            self._sqlite_conn = sqlite3.connect(self._sqlite_path, check_same_thread=False)
            self._sqlite_conn.row_factory = sqlite3.Row
        return self._sqlite_conn

    def _format_sql(self, sql: str) -> str:
        return sql.replace("?", "%s") if self._use_postgres else sql

    def _exec(
        self,
        sql: str,
        params: tuple = (),
        fetch: str = "none",
    ) -> Any:
        formatted = self._format_sql(sql)
        with self._lock:
            for attempt in range(2):
                try:
                    conn = self._get_conn()
                    cur = conn.cursor()
                    cur.execute(formatted, params)
                    result = None
                    if fetch == "one":
                        row = cur.fetchone()
                        result = dict(row) if row is not None else None
                    elif fetch == "all":
                        rows = cur.fetchall()
                        result = [dict(r) for r in rows]
                    elif fetch == "rowcount":
                        result = cur.rowcount
                    if not self._use_postgres:
                        conn.commit()
                    cur.close()
                    return result
                except Exception:
                    if self._use_postgres and attempt == 0:
                        self._pg_conn = None
                        continue
                    raise

    def _init_schema(self) -> None:
        statements = [
            """
            CREATE TABLE IF NOT EXISTS custom_mailboxes (
                email TEXT PRIMARY KEY,
                domain TEXT NOT NULL,
                local_part TEXT NOT NULL,
                created_at DOUBLE PRECISION NOT NULL,
                expires_at DOUBLE PRECISION NOT NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS custom_messages (
                id TEXT PRIMARY KEY,
                recipient_email TEXT NOT NULL,
                sender TEXT NOT NULL,
                sender_name TEXT NOT NULL,
                subject TEXT NOT NULL,
                preview TEXT NOT NULL,
                text_body TEXT NOT NULL,
                html_body TEXT NOT NULL,
                otp_code TEXT,
                received_at TEXT NOT NULL,
                created_at DOUBLE PRECISION NOT NULL,
                expires_at DOUBLE PRECISION NOT NULL,
                is_read INTEGER NOT NULL DEFAULT 0,
                source TEXT NOT NULL DEFAULT 'custom-domain'
            )
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_custom_messages_recipient_created
            ON custom_messages (recipient_email, created_at DESC)
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_custom_mailboxes_expires
            ON custom_mailboxes (expires_at)
            """,
            """
            CREATE INDEX IF NOT EXISTS idx_custom_messages_expires
            ON custom_messages (expires_at)
            """,
        ]
        for stmt in statements:
            self._exec(stmt)

    def purge_expired(self, now: Optional[float] = None, force: bool = False) -> None:
        ts = now if now is not None else time.time()
        with self._lock:
            if not force and ts - self._last_purge < 30.0:
                return
            self._last_purge = ts
            self._exec("DELETE FROM custom_messages WHERE expires_at <= ?", (ts,))
            self._exec("DELETE FROM custom_mailboxes WHERE expires_at <= ?", (ts,))

    def get_mailbox(self, email: str, now: Optional[float] = None) -> Optional[Dict[str, Any]]:
        ts = now if now is not None else time.time()
        key = email.strip().lower()
        row = self._exec(
            "SELECT email, domain, local_part, created_at, expires_at FROM custom_mailboxes WHERE email = ?",
            (key,),
            fetch="one",
        )
        if not row:
            return None
        if float(row["expires_at"]) <= ts:
            self.delete_mailbox(key)
            return None
        return row

    def create_mailbox(
        self,
        email: str,
        local_part: str,
        domain: str,
        ttl_seconds: int = 86400,
        allow_existing: bool = False,
        now: Optional[float] = None,
    ) -> Dict[str, Any]:
        ts = now if now is not None else time.time()
        key = email.strip().lower()
        with self._lock:
            self.purge_expired(now=ts)
            existing = self.get_mailbox(key, now=ts)
            if existing:
                if allow_existing:
                    return existing
                raise MailboxConflictError(key, float(existing["expires_at"]))
            expires_at = ts + ttl_seconds
            self._exec(
                """
                INSERT INTO custom_mailboxes (email, domain, local_part, created_at, expires_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(email) DO UPDATE SET
                    domain = excluded.domain,
                    local_part = excluded.local_part,
                    created_at = excluded.created_at,
                    expires_at = excluded.expires_at
                """,
                (key, domain.lower(), local_part.lower(), ts, expires_at),
            )
            return {
                "email": key,
                "domain": domain.lower(),
                "local_part": local_part.lower(),
                "created_at": ts,
                "expires_at": expires_at,
            }

    def ensure_mailbox(
        self,
        email: str,
        local_part: str,
        domain: str,
        ttl_seconds: int = 86400,
        now: Optional[float] = None,
    ) -> Dict[str, Any]:
        return self.create_mailbox(
            email=email,
            local_part=local_part,
            domain=domain,
            ttl_seconds=ttl_seconds,
            allow_existing=True,
            now=now,
        )

    def save_message(
        self,
        msg: Dict[str, Any],
        expires_at: float,
        max_per_mailbox: int = 100,
        now: Optional[float] = None,
    ) -> Dict[str, Any]:
        ts = now if now is not None else time.time()
        recipient = msg["to"].strip().lower()
        with self._lock:
            self.purge_expired(now=ts)
            self._exec(
                """
                INSERT INTO custom_messages (
                    id, recipient_email, sender, sender_name, subject, preview,
                    text_body, html_body, otp_code, received_at, created_at, expires_at, is_read, source
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    msg["id"],
                    recipient,
                    msg["sender"],
                    msg["sender_name"],
                    msg["subject"],
                    msg["preview"],
                    msg["text_body"],
                    msg["html_body"],
                    msg.get("otp_code"),
                    msg["received_at"],
                    ts,
                    expires_at,
                    1 if msg.get("is_read") else 0,
                    msg.get("source", "custom-domain"),
                ),
            )
            overflow = self._exec(
                """
                SELECT id FROM custom_messages
                WHERE recipient_email = ?
                ORDER BY created_at DESC
                LIMIT -1 OFFSET ?
                """ if not self._use_postgres else """
                SELECT id FROM custom_messages
                WHERE recipient_email = ?
                ORDER BY created_at DESC
                OFFSET ?
                """,
                (recipient, max_per_mailbox),
                fetch="all",
            )
            if overflow:
                for row in overflow:
                    self._exec("DELETE FROM custom_messages WHERE id = ?", (row["id"],))
        return msg

    def list_messages(self, email: str, now: Optional[float] = None) -> List[Dict[str, Any]]:
        ts = now if now is not None else time.time()
        key = email.strip().lower()
        self.purge_expired(now=ts)
        rows = self._exec(
            """
            SELECT id, recipient_email, sender, sender_name, subject, preview,
                   received_at, otp_code, is_read, source
            FROM custom_messages
            WHERE recipient_email = ? AND expires_at > ?
            ORDER BY created_at DESC
            """,
            (key, ts),
            fetch="all",
        )
        return [
            {
                "id": r["id"],
                "sender": r["sender"],
                "sender_name": r["sender_name"],
                "subject": r["subject"],
                "preview": r["preview"],
                "received_at": r["received_at"],
                "otp_code": r.get("otp_code"),
                "is_read": bool(r.get("is_read", 0)),
                "source": r.get("source", "custom-domain"),
                "to": r["recipient_email"],
            }
            for r in (rows or [])
        ]

    def get_message_detail(
        self,
        email: str,
        message_id: str,
        now: Optional[float] = None,
    ) -> Optional[Dict[str, Any]]:
        ts = now if now is not None else time.time()
        key = email.strip().lower()
        row = self._exec(
            """
            SELECT id, recipient_email, sender, sender_name, subject, preview,
                   text_body, html_body, otp_code, received_at, is_read, source
            FROM custom_messages
            WHERE recipient_email = ? AND id = ? AND expires_at > ?
            """,
            (key, message_id, ts),
            fetch="one",
        )
        if not row:
            return None
        self._exec("UPDATE custom_messages SET is_read = 1 WHERE id = ?", (message_id,))
        return {
            "id": row["id"],
            "sender": row["sender"],
            "sender_name": row["sender_name"],
            "subject": row["subject"],
            "preview": row["preview"],
            "received_at": row["received_at"],
            "otp_code": row.get("otp_code"),
            "is_read": True,
            "source": row.get("source", "custom-domain"),
            "to": row["recipient_email"],
            "text_body": row["text_body"],
            "html_body": row["html_body"],
        }

    def clear_messages(self, email: str) -> int:
        key = email.strip().lower()
        with self._lock:
            deleted = self._exec(
                "DELETE FROM custom_messages WHERE recipient_email = ?",
                (key,),
                fetch="rowcount",
            )
            return int(deleted or 0)

    def delete_mailbox(self, email: str) -> bool:
        key = email.strip().lower()
        with self._lock:
            self._exec("DELETE FROM custom_messages WHERE recipient_email = ?", (key,))
            deleted = self._exec(
                "DELETE FROM custom_mailboxes WHERE email = ?",
                (key,),
                fetch="rowcount",
            )
            return bool(deleted and deleted > 0)

    def close(self) -> None:
        with self._lock:
            if self._sqlite_conn is not None:
                self._sqlite_conn.close()
                self._sqlite_conn = None
            if self._pg_conn is not None:
                self._pg_conn.close()
                self._pg_conn = None

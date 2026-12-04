"""
semantic_memory.py — Semantic Case Memory for DeepGuard AI Agent

Stores case data as searchable records in SQLite.
Provides keyword + metadata-aware search so the agent can find
relevant cases, scan results, and evidence without embeddings.

The agent uses these as a "semantic" read layer — it queries this
store to load context before reasoning or modifying data.
"""

import sqlite3
import json
import threading
from pathlib import Path
from datetime import datetime
from typing import List, Dict, Any, Optional

_DB = Path("agent_memory.sqlite")
_lock = threading.Lock()
_conn = None

def _get_conn() -> sqlite3.Connection:
    global _conn
    if _conn is None:
        _conn = sqlite3.connect(str(_DB), check_same_thread=False, timeout=30)
        _conn.execute("PRAGMA journal_mode=WAL")
        _conn.execute("PRAGMA busy_timeout=30000")
        _conn.row_factory = sqlite3.Row
        _conn.execute("PRAGMA synchronous=NORMAL")
    return _conn


def _init_tables():
    conn = _get_conn()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS semantic_cases (
            case_id     TEXT PRIMARY KEY,
            user_id     TEXT DEFAULT '',
            platform    TEXT,
            is_intimate INTEGER DEFAULT 0,
            is_minor    INTEGER DEFAULT 0,
            status      TEXT DEFAULT 'open',
            confidence  REAL DEFAULT 0,
            verdict     TEXT DEFAULT '',
            file_hash   TEXT DEFAULT '',
            content_url TEXT DEFAULT '',
            description TEXT DEFAULT '',
            sections    TEXT DEFAULT '',
            archived_url TEXT DEFAULT '',
            pdf_url     TEXT DEFAULT '',
            last_updated TEXT
        );

        CREATE TABLE IF NOT EXISTS semantic_events (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            case_id     TEXT NOT NULL,
            event_type  TEXT NOT NULL,
            payload     TEXT,
            created_at  TEXT
        );
    """)
    # Migration: add user_id column if it doesn't exist
    try:
        conn.execute("ALTER TABLE semantic_cases ADD COLUMN user_id TEXT DEFAULT ''")
    except Exception:
        pass  # Column already exists
    conn.commit()


_init_tables()


# ── Write API ──────────────────────────────────────────────────────────

def upsert_case(case: Dict[str, Any]):
    """Store or update a case in semantic memory."""
    with _lock:
        conn = _get_conn()
        conn.execute("""
            INSERT INTO semantic_cases
              (case_id, user_id, platform, is_intimate, is_minor, status, confidence,
               verdict, file_hash, content_url, description, sections,
               archived_url, pdf_url, last_updated)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(case_id) DO UPDATE SET
              user_id     = excluded.user_id,
              platform    = excluded.platform,
              is_intimate = excluded.is_intimate,
              is_minor    = excluded.is_minor,
              status      = excluded.status,
              confidence  = excluded.confidence,
              verdict     = excluded.verdict,
              file_hash   = excluded.file_hash,
              content_url = excluded.content_url,
              description = excluded.description,
              sections    = excluded.sections,
              archived_url= excluded.archived_url,
              pdf_url     = excluded.pdf_url,
              last_updated= excluded.last_updated
        """, (
            case.get("case_id", ""),
            case.get("user_id", ""),
            case.get("platform", ""),
            int(case.get("is_intimate", False)),
            int(case.get("is_minor", False)),
            case.get("status", "open"),
            float(case.get("confidence", 0)),
            case.get("verdict", ""),
            case.get("file_hash", ""),
            case.get("content_url", ""),
            case.get("description", ""),
            case.get("sections", ""),
            case.get("archived_url", ""),
            case.get("pdf_url", ""),
            datetime.utcnow().isoformat(),
        ))
        conn.commit()


def update_case_field(case_id: str, **kwargs):
    """Partially update a case's fields in semantic memory."""
    with _lock:
        conn = _get_conn()
        allowed = {"platform", "is_intimate", "is_minor", "status", "confidence",
                    "verdict", "file_hash", "content_url", "description",
                    "sections", "archived_url", "pdf_url"}
        updates = {k: v for k, v in kwargs.items() if k in allowed}
        if not updates:
            return
        updates["last_updated"] = datetime.utcnow().isoformat()
        set_clause = ", ".join(f"{k} = ?" for k in updates)
        values = list(updates.values()) + [case_id]
        conn.execute(f"UPDATE semantic_cases SET {set_clause} WHERE case_id = ?", values)
        conn.commit()


def log_event(case_id: str, event_type: str, payload: Dict[str, Any]):
    """Log an action event for a case (audit trail)."""
    with _lock:
        conn = _get_conn()
        conn.execute(
            "INSERT INTO semantic_events (case_id, event_type, payload, created_at) VALUES (?,?,?,?)",
            (case_id, event_type, json.dumps(payload), datetime.utcnow().isoformat()),
        )
        conn.commit()


# ── Read / Search API ──────────────────────────────────────────────────

def get_case(case_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a specific case by ID."""
    conn = _get_conn()
    row = conn.execute(
        "SELECT * FROM semantic_cases WHERE case_id = ?", (case_id,)
    ).fetchone()
    return dict(row) if row else None


def search_cases(
    query: str = "",
    platform: Optional[str] = None,
    status: Optional[str] = None,
    is_intimate: Optional[bool] = None,
    is_minor: Optional[bool] = None,
    min_confidence: Optional[float] = None,
    user_id: Optional[str] = None,
    limit: int = 10,
) -> List[Dict[str, Any]]:
    """
    Keyword + metadata search across all cases in semantic memory.
    Matches query against platform, status, verdict, description, sections.
    """
    conn = _get_conn()
    conditions = []
    params = []

    if query.strip():
        kw = f"%{query.lower()}%"
        conditions.append("""(
            lower(platform) LIKE ? OR lower(status) LIKE ? OR
            lower(verdict) LIKE ? OR lower(description) LIKE ? OR
            lower(sections) LIKE ? OR lower(content_url) LIKE ?
        )""")
        params.extend([kw, kw, kw, kw, kw, kw])

    if platform:
        conditions.append("lower(platform) LIKE ?")
        params.append(f"%{platform.lower()}%")
    if status:
        conditions.append("lower(status) = ?")
        params.append(status.lower())
    if is_intimate is not None:
        conditions.append("is_intimate = ?")
        params.append(int(is_intimate))
    if is_minor is not None:
        conditions.append("is_minor = ?")
        params.append(int(is_minor))
    if min_confidence is not None:
        conditions.append("confidence >= ?")
        params.append(float(min_confidence))
    if user_id:
        conditions.append("user_id = ?")
        params.append(user_id)

    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    rows = conn.execute(
        f"SELECT * FROM semantic_cases {where} ORDER BY last_updated DESC LIMIT ?",
        params + [limit],
    ).fetchall()
    return [dict(r) for r in rows]


def list_all_cases(limit: int = 20, user_id: Optional[str] = None) -> List[Dict[str, Any]]:
    conn = _get_conn()
    if user_id:
        rows = conn.execute(
            "SELECT * FROM semantic_cases WHERE user_id = ? ORDER BY last_updated DESC LIMIT ?",
            (user_id, limit),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM semantic_cases ORDER BY last_updated DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(r) for r in rows]


def get_case_events(case_id: str) -> List[Dict[str, Any]]:
    conn = _get_conn()
    rows = conn.execute(
        "SELECT * FROM semantic_events WHERE case_id = ? ORDER BY id ASC",
        (case_id,),
    ).fetchall()
    return [dict(r) for r in rows]

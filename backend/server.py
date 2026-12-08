#!/usr/bin/env python3
"""BUDEKA Pro — SQLite Cloud Persistence API (Contabo VPS)."""
import json
import os
import sqlite3
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

DB_PATH = os.environ.get("BUDEKA_DB_PATH", "/var/lib/budeka/budeka.db")
HOST = os.environ.get("BUDEKA_API_HOST", "127.0.0.1")
PORT = int(os.environ.get("BUDEKA_API_PORT", "8787"))
MAX_BODY_BYTES = 10 * 1024 * 1024


def init_db() -> None:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                customer TEXT DEFAULT '',
                modules_count INTEGER DEFAULT 0,
                data_json TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """
        )
        conn.commit()


class BudekaHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:
        pass

    def _send_json(self, code: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        if path == "/api/health":
            with sqlite3.connect(DB_PATH) as conn:
                cnt = conn.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
            self._send_json(200, {"ok": True, "engine": "budeka-sqlite", "projects": cnt})
            return

        if path == "/api/projects":
            with sqlite3.connect(DB_PATH) as conn:
                conn.row_factory = sqlite3.Row
                rows = conn.execute(
                    "SELECT id, name, customer, modules_count, updated_at FROM projects ORDER BY updated_at DESC LIMIT 100"
                ).fetchall()
            self._send_json(200, {"ok": True, "projects": [dict(r) for r in rows]})
            return

        if path.startswith("/api/projects/"):
            pid = unquote(path[len("/api/projects/"):]).strip()
            if not pid:
                self._send_json(400, {"ok": False, "error": "Missing project id"})
                return
            with sqlite3.connect(DB_PATH) as conn:
                conn.row_factory = sqlite3.Row
                row = conn.execute("SELECT * FROM projects WHERE id = ?", (pid,)).fetchone()
            if not row:
                self._send_json(404, {"ok": False, "error": "Project not found"})
                return
            self._send_json(
                200,
                {
                    "ok": True,
                    "id": row["id"],
                    "name": row["name"],
                    "customer": row["customer"],
                    "modules_count": row["modules_count"],
                    "updated_at": row["updated_at"],
                    "data": json.loads(row["data_json"]),
                },
            )
            return

        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self) -> None:
        path = self.path.split("?", 1)[0]
        if path != "/api/projects":
            self._send_json(404, {"ok": False, "error": "Not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(400, {"ok": False, "error": "Invalid Content-Length"})
            return
        if length <= 0 or length > MAX_BODY_BYTES:
            self._send_json(413, {"ok": False, "error": "Payload too large or empty"})
            return
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            self._send_json(400, {"ok": False, "error": "Invalid JSON"})
            return

        pid = str(payload.get("id") or f"proj_{int(time.time() * 1000)}").strip()[:128]
        name = str(payload.get("name") or "Adsız Proje").strip()[:200]
        customer = str(payload.get("customer") or "").strip()[:200]
        data = payload.get("data")
        if not isinstance(data, dict) or not isinstance(data.get("walls"), list):
            self._send_json(400, {"ok": False, "error": "Invalid project data"})
            return
        modules_count = int(payload.get("modules_count") or len(data.get("modules") or []))
        now = int(time.time())

        with sqlite3.connect(DB_PATH) as conn:
            conn.execute(
                """
                INSERT INTO projects (id, name, customer, modules_count, data_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    name=excluded.name,
                    customer=excluded.customer,
                    modules_count=excluded.modules_count,
                    data_json=excluded.data_json,
                    updated_at=excluded.updated_at
                """,
                (pid, name, customer, modules_count, json.dumps(data, ensure_ascii=False), now),
            )
            conn.commit()

        self._send_json(200, {"ok": True, "id": pid, "updated_at": now})

    def do_DELETE(self) -> None:
        path = self.path.split("?", 1)[0]
        if not path.startswith("/api/projects/"):
            self._send_json(404, {"ok": False, "error": "Not found"})
            return
        pid = unquote(path[len("/api/projects/"):]).strip()
        with sqlite3.connect(DB_PATH) as conn:
            cur = conn.execute("DELETE FROM projects WHERE id = ?", (pid,))
            conn.commit()
        self._send_json(200, {"ok": True, "deleted": cur.rowcount})


if __name__ == "__main__":
    init_db()
    srv = ThreadingHTTPServer((HOST, PORT), BudekaHandler)
    print(f"BUDEKA SQLite API listening on http://{HOST}:{PORT}", flush=True)
    srv.serve_forever()

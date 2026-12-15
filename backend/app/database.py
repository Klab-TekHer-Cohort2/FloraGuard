import json
import re
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator


SCHEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'reviewer', 'farmer')),
    created_at TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expiry ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    input_channel TEXT NOT NULL CHECK(input_channel IN ('SMARTPHONE', 'USSD', 'IVR')),
    image_path TEXT,
    ai_status TEXT NOT NULL,
    predicted_problem TEXT,
    reported_problem TEXT,
    severity TEXT NOT NULL,
    confidence REAL,
    latitude REAL,
    longitude REAL,
    area TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    weather_status TEXT NOT NULL,
    temperature REAL,
    humidity REAL,
    weather_timestamp TEXT,
    risk_level TEXT NOT NULL,
    risk_score INTEGER NOT NULL,
    risk_reasons TEXT NOT NULL,
    alert_generated INTEGER NOT NULL DEFAULT 0,
    is_sample INTEGER NOT NULL DEFAULT 0,
    review_status TEXT NOT NULL DEFAULT 'pending'
        CHECK(review_status IN ('pending', 'confirmed', 'dismissed')),
    reviewed_by INTEGER REFERENCES users(id),
    reviewed_at TEXT,
    owner_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    submission_key_hash TEXT,
    submission_fingerprint TEXT
);

CREATE INDEX IF NOT EXISTS idx_reports_area_timestamp
    ON reports(area, timestamp);
CREATE INDEX IF NOT EXISTS idx_reports_problem_timestamp
    ON reports(predicted_problem, reported_problem, timestamp);
CREATE INDEX IF NOT EXISTS idx_reports_channel
    ON reports(input_channel);

CREATE TABLE IF NOT EXISTS weather_observations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    temperature REAL,
    humidity REAL,
    observed_at TEXT,
    source TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS risk_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE,
    risk_level TEXT NOT NULL,
    risk_score INTEGER NOT NULL,
    reasons TEXT NOT NULL,
    calculated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_id INTEGER NOT NULL UNIQUE REFERENCES reports(id) ON DELETE CASCADE,
    problem TEXT NOT NULL,
    risk_level TEXT NOT NULL,
    area TEXT NOT NULL,
    reason TEXT NOT NULL,
    guidance TEXT NOT NULL,
    created_at TEXT NOT NULL,
    delivery_channels TEXT NOT NULL,
    delivery_status TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_alerts_area_created
    ON alerts(area, created_at);

CREATE TABLE IF NOT EXISTS ivr_sessions (
    session_id TEXT PRIMARY KEY,
    state TEXT NOT NULL,
    selected_problem TEXT,
    selected_severity TEXT,
    selected_area TEXT,
    caller_number TEXT,
    language TEXT,
    source TEXT NOT NULL DEFAULT 'simulator',
    call_status TEXT NOT NULL DEFAULT 'active',
    started_at TEXT,
    ended_at TEXT,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ivr_interactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    state_before TEXT,
    digit TEXT,
    state_after TEXT,
    response TEXT NOT NULL,
    report_id INTEGER,
    source TEXT NOT NULL DEFAULT 'simulator',
    caller_number TEXT,
    callback_key TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ivr_interactions_session
    ON ivr_interactions(session_id, created_at);

CREATE TABLE IF NOT EXISTS ivr_callback_events (
    callback_key TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    is_active TEXT,
    received_at TEXT NOT NULL
);
"""


class Database:
    def __init__(self, path: str | Path):
        self.path = str(path)

    def connect(self) -> sqlite3.Connection:
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(self.path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA busy_timeout = 10000")
        return connection

    @contextmanager
    def session(self) -> Iterator[sqlite3.Connection]:
        connection = self.connect()
        try:
            yield connection
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    def initialize(self) -> None:
        connection = self.connect()
        try:
            connection.execute("PRAGMA foreign_keys = OFF")
            connection.execute("BEGIN")
            self._migrate_user_roles(connection)
            connection.commit()
            connection.execute("PRAGMA foreign_keys = ON")
            connection.executescript(SCHEMA)
            self._ensure_columns(connection)
            connection.commit()
        except Exception:
            connection.rollback()
            raise
        finally:
            connection.close()

    @staticmethod
    def _migrate_user_roles(connection: sqlite3.Connection) -> None:
        row = connection.execute(
            "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
        ).fetchone()
        if not row or not row["sql"]:
            return
        normalized_sql = re.sub(r"\s+", "", row["sql"].lower())
        if "check(rolein('admin','reviewer'))" not in normalized_sql:
            return

        columns = {
            column["name"]
            for column in connection.execute("PRAGMA table_info(users)")
        }
        active_expression = "is_active" if "is_active" in columns else "1"
        connection.execute(
            """
            CREATE TABLE users_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL COLLATE NOCASE UNIQUE,
                password_salt TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('admin', 'reviewer', 'farmer')),
                created_at TEXT NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 1
            )
            """
        )
        connection.execute(
            f"""
            INSERT INTO users_new (
                id, username, password_salt, password_hash, role, created_at, is_active
            )
            SELECT id, username, password_salt, password_hash, role, created_at,
                   {active_expression}
            FROM users
            """
        )
        connection.execute("DROP TABLE users")
        connection.execute("ALTER TABLE users_new RENAME TO users")

    @staticmethod
    def _ensure_columns(connection: sqlite3.Connection) -> None:
        report_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(reports)")
        }
        report_migrations = {
            "review_status": (
                "TEXT NOT NULL DEFAULT 'pending' "
                "CHECK(review_status IN ('pending', 'confirmed', 'dismissed'))"
            ),
            "reviewed_by": "INTEGER REFERENCES users(id)",
            "reviewed_at": "TEXT",
            "owner_user_id": "INTEGER REFERENCES users(id) ON DELETE SET NULL",
            "submission_key_hash": "TEXT",
            "submission_fingerprint": "TEXT",
        }
        for name, column_type in report_migrations.items():
            if name not in report_columns:
                connection.execute(
                    f"ALTER TABLE reports ADD COLUMN {name} {column_type}"
                )
        user_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(users)")
        }
        if "is_active" not in user_columns:
            connection.execute(
                "ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1"
            )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_reports_review_status ON reports(review_status)"
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_reports_owner_timestamp "
            "ON reports(owner_user_id, timestamp)"
        )
        connection.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_submission_key_hash "
            "ON reports(submission_key_hash) WHERE submission_key_hash IS NOT NULL"
        )

        session_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(ivr_sessions)")
        }
        session_migrations = {
            "caller_number": "TEXT",
            "language": "TEXT",
            "source": "TEXT NOT NULL DEFAULT 'simulator'",
            "call_status": "TEXT NOT NULL DEFAULT 'active'",
            "started_at": "TEXT",
            "ended_at": "TEXT",
        }
        for name, column_type in session_migrations.items():
            if name not in session_columns:
                connection.execute(
                    f"ALTER TABLE ivr_sessions ADD COLUMN {name} {column_type}"
                )

        interaction_columns = {
            row["name"]
            for row in connection.execute("PRAGMA table_info(ivr_interactions)")
        }
        interaction_migrations = {
            "caller_number": "TEXT",
            "callback_key": "TEXT",
        }
        for name, column_type in interaction_migrations.items():
            if name not in interaction_columns:
                connection.execute(
                    f"ALTER TABLE ivr_interactions ADD COLUMN {name} {column_type}"
                )

    def create_user(
        self,
        username: str,
        password_salt: str,
        password_hash: str,
        role: str,
        created_at: str,
    ) -> dict[str, Any]:
        with self.session() as connection:
            cursor = connection.execute(
                """
                INSERT INTO users (username, password_salt, password_hash, role, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (username, password_salt, password_hash, role, created_at),
            )
            row = connection.execute(
                "SELECT id, username, role, created_at, is_active FROM users WHERE id = ?",
                (cursor.lastrowid,),
            ).fetchone()
        result = dict(row)
        result["is_active"] = bool(result["is_active"])
        return result

    def ensure_bootstrap_admin(
        self,
        username: str,
        password_salt: str,
        password_hash: str,
        created_at: str,
    ) -> None:
        with self.session() as connection:
            existing = connection.execute(
                "SELECT role FROM users WHERE username = ?", (username,)
            ).fetchone()
            if existing:
                if existing["role"] != "admin":
                    raise ValueError(
                        "The configured bootstrap administrator username belongs to a non-admin user."
                    )
                return
            connection.execute(
                """
                INSERT INTO users (username, password_salt, password_hash, role, created_at)
                VALUES (?, ?, ?, 'admin', ?)
                """,
                (username, password_salt, password_hash, created_at),
            )

    def get_user_by_username(self, username: str) -> dict[str, Any] | None:
        with self.session() as connection:
            row = connection.execute(
                "SELECT * FROM users WHERE username = ?", (username,)
            ).fetchone()
        return dict(row) if row else None

    def create_auth_session(
        self, token_hash: str, user_id: int, created_at: str, expires_at: str
    ) -> None:
        with self.session() as connection:
            connection.execute(
                "DELETE FROM auth_sessions WHERE expires_at <= ?", (created_at,)
            )
            connection.execute(
                """
                INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at)
                VALUES (?, ?, ?, ?)
                """,
                (token_hash, user_id, created_at, expires_at),
            )

    def get_session_user(self, token_hash: str, now: str) -> dict[str, Any] | None:
        with self.session() as connection:
            row = connection.execute(
                """
                SELECT users.id, users.username, users.role, users.created_at
                FROM auth_sessions
                JOIN users ON users.id = auth_sessions.user_id
                WHERE auth_sessions.token_hash = ? AND auth_sessions.expires_at > ?
                    AND users.is_active = 1
                """,
                (token_hash, now),
            ).fetchone()
        return dict(row) if row else None

    def delete_auth_session(self, token_hash: str) -> None:
        with self.session() as connection:
            connection.execute(
                "DELETE FROM auth_sessions WHERE token_hash = ?", (token_hash,)
            )

    def list_reviewers(self) -> list[dict[str, Any]]:
        with self.session() as connection:
            rows = connection.execute(
                """
                SELECT id, username, role, created_at, is_active
                FROM users
                WHERE role = 'reviewer'
                ORDER BY username COLLATE NOCASE
                """
            ).fetchall()
        return [
            {**dict(row), "is_active": bool(row["is_active"])}
            for row in rows
        ]

    def set_reviewer_active(
        self, reviewer_id: int, is_active: bool
    ) -> dict[str, Any] | None:
        with self.session() as connection:
            cursor = connection.execute(
                """
                UPDATE users
                SET is_active = ?
                WHERE id = ? AND role = 'reviewer'
                """,
                (int(is_active), reviewer_id),
            )
            if cursor.rowcount == 0:
                return None
            if not is_active:
                connection.execute(
                    "DELETE FROM auth_sessions WHERE user_id = ?", (reviewer_id,)
                )
            row = connection.execute(
                """
                SELECT id, username, role, created_at, is_active
                FROM users WHERE id = ?
                """,
                (reviewer_id,),
            ).fetchone()
        result = dict(row)
        result["is_active"] = bool(result["is_active"])
        return result

    def review_report(
        self, report_id: int, review_status: str, reviewer_id: int, reviewed_at: str
    ) -> tuple[dict[str, Any] | None, bool]:
        with self.session() as connection:
            row = connection.execute(
                "SELECT review_status FROM reports WHERE id = ?", (report_id,)
            ).fetchone()
            if not row:
                return None, False
            if row["review_status"] == review_status:
                report_row = connection.execute(
                    """
                    SELECT reports.*, users.username AS reviewer_username
                    FROM reports
                    LEFT JOIN users ON users.id = reports.reviewed_by
                    WHERE reports.id = ?
                    """,
                    (report_id,),
                ).fetchone()
                return self._report_dict(report_row), False

            connection.execute(
                """
                UPDATE reports
                SET review_status = ?, reviewed_by = ?, reviewed_at = ?
                WHERE id = ?
                """,
                (review_status, reviewer_id, reviewed_at, report_id),
            )
            if review_status != "confirmed":
                connection.execute(
                    "DELETE FROM alerts WHERE report_id = ?", (report_id,)
                )
                connection.execute(
                    "UPDATE reports SET alert_generated = 0 WHERE id = ?",
                    (report_id,),
                )
            report_row = connection.execute(
                """
                SELECT reports.*, users.username AS reviewer_username
                FROM reports
                LEFT JOIN users ON users.id = reports.reviewed_by
                WHERE reports.id = ?
                """,
                (report_id,),
            ).fetchone()
        return self._report_dict(report_row), True

    def update_report_risk(
        self,
        report_id: int,
        risk: dict[str, Any],
        alert: dict[str, Any] | None,
    ) -> None:
        with self.session() as connection:
            connection.execute(
                """
                UPDATE reports
                SET risk_level = ?, risk_score = ?, risk_reasons = ?, alert_generated = ?
                WHERE id = ?
                """,
                (
                    risk["risk_level"],
                    risk["risk_score"],
                    json.dumps(risk["reasons"]),
                    int(alert is not None),
                    report_id,
                ),
            )
            connection.execute(
                """
                INSERT INTO risk_results (report_id, risk_level, risk_score, reasons, calculated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(report_id) DO UPDATE SET
                    risk_level = excluded.risk_level,
                    risk_score = excluded.risk_score,
                    reasons = excluded.reasons,
                    calculated_at = excluded.calculated_at
                """,
                (
                    report_id,
                    risk["risk_level"],
                    risk["risk_score"],
                    json.dumps(risk["reasons"]),
                    risk["calculated_at"],
                ),
            )
            if alert:
                connection.execute(
                    """
                    INSERT INTO alerts (
                        report_id, problem, risk_level, area, reason, guidance,
                        created_at, delivery_channels, delivery_status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(report_id) DO UPDATE SET
                        problem = excluded.problem,
                        risk_level = excluded.risk_level,
                        area = excluded.area,
                        reason = excluded.reason,
                        guidance = excluded.guidance,
                        created_at = excluded.created_at,
                        delivery_channels = excluded.delivery_channels,
                        delivery_status = excluded.delivery_status
                    """,
                    (
                        report_id,
                        alert["problem"],
                        alert["risk_level"],
                        alert["area"],
                        alert["reason"],
                        alert["guidance"],
                        alert["created_at"],
                        json.dumps(alert["delivery_channels"]),
                        alert["delivery_status"],
                    ),
                )
            else:
                connection.execute(
                    "DELETE FROM alerts WHERE report_id = ?", (report_id,)
                )

    def health(self) -> bool:
        with self.session() as connection:
            connection.execute("SELECT 1").fetchone()
            connection.execute("BEGIN IMMEDIATE")
            connection.execute(
                "CREATE TEMP TABLE IF NOT EXISTS _floraguard_write_probe (value INTEGER)"
            )
            connection.execute(
                "INSERT INTO _floraguard_write_probe (value) VALUES (1)"
            )
            connection.rollback()
        return True

    def writable(self) -> bool:
        try:
            with self.session() as connection:
                connection.execute("BEGIN IMMEDIATE")
                connection.execute(
                    "CREATE TEMP TABLE IF NOT EXISTS _floraguard_write_probe (value INTEGER)"
                )
                connection.execute(
                    "INSERT INTO _floraguard_write_probe (value) VALUES (1)"
                )
                connection.rollback()
            return True
        except sqlite3.Error:
            return False

    def save_report(
        self,
        report: dict[str, Any],
        weather: dict[str, Any],
        risk: dict[str, Any],
        alert: dict[str, Any] | None,
    ) -> dict[str, Any]:
        with self.session() as connection:
            cursor = connection.execute(
                """
                INSERT INTO reports (
                    input_channel, image_path, ai_status, predicted_problem, reported_problem,
                    severity, confidence, latitude, longitude, area, timestamp,
                    weather_status, temperature, humidity, weather_timestamp,
                    risk_level, risk_score, risk_reasons, alert_generated, is_sample,
                    owner_user_id, submission_key_hash, submission_fingerprint
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    report["input_channel"],
                    report.get("image_path"),
                    report["ai_status"],
                    report.get("predicted_problem"),
                    report.get("reported_problem"),
                    report["severity"],
                    report.get("confidence"),
                    report.get("latitude"),
                    report.get("longitude"),
                    report["area"],
                    report["timestamp"],
                    weather["status"],
                    weather.get("temperature"),
                    weather.get("humidity"),
                    weather.get("observed_at"),
                    risk["risk_level"],
                    risk["risk_score"],
                    json.dumps(risk["reasons"]),
                    int(alert is not None),
                    int(report.get("is_sample", False)),
                    report.get("owner_user_id"),
                    report.get("submission_key_hash"),
                    report.get("submission_fingerprint"),
                ),
            )
            report_id = int(cursor.lastrowid)
            connection.execute(
                """
                INSERT INTO weather_observations
                    (report_id, status, temperature, humidity, observed_at, source)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    report_id,
                    weather["status"],
                    weather.get("temperature"),
                    weather.get("humidity"),
                    weather.get("observed_at"),
                    weather.get("source", "open-meteo"),
                ),
            )
            connection.execute(
                """
                INSERT INTO risk_results (report_id, risk_level, risk_score, reasons, calculated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    report_id,
                    risk["risk_level"],
                    risk["risk_score"],
                    json.dumps(risk["reasons"]),
                    risk["calculated_at"],
                ),
            )
            if alert:
                connection.execute(
                    """
                    INSERT INTO alerts (
                        report_id, problem, risk_level, area, reason, guidance,
                        created_at, delivery_channels, delivery_status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        report_id,
                        alert["problem"],
                        alert["risk_level"],
                        alert["area"],
                        alert["reason"],
                        alert["guidance"],
                        alert["created_at"],
                        json.dumps(alert["delivery_channels"]),
                        alert["delivery_status"],
                    ),
                )
        return self.get_report(report_id)

    def get_report_by_submission_key_hash(
        self, submission_key_hash: str
    ) -> dict[str, Any] | None:
        with self.session() as connection:
            row = connection.execute(
                """
                SELECT reports.*, users.username AS reviewer_username
                FROM reports
                LEFT JOIN users ON users.id = reports.reviewed_by
                WHERE reports.submission_key_hash = ?
                """,
                (submission_key_hash,),
            ).fetchone()
        return self._report_dict(row) if row else None

    def get_report(self, report_id: int) -> dict[str, Any] | None:
        with self.session() as connection:
            row = connection.execute(
                """
                SELECT reports.*, users.username AS reviewer_username
                FROM reports
                LEFT JOIN users ON users.id = reports.reviewed_by
                WHERE reports.id = ?
                """,
                (report_id,),
            ).fetchone()
        return self._report_dict(row) if row else None

    def list_reports(
        self,
        area: str | None = None,
        input_channel: str | None = None,
        limit: int = 100,
        review_status: str | None = None,
        owner_user_id: int | None = None,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        parameters: list[Any] = []
        if area:
            clauses.append("area = ?")
            parameters.append(area)
        if input_channel:
            clauses.append("input_channel = ?")
            parameters.append(input_channel)
        if review_status:
            clauses.append("review_status = ?")
            parameters.append(review_status)
        if owner_user_id is not None:
            clauses.append("owner_user_id = ?")
            parameters.append(owner_user_id)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        parameters.append(limit)
        with self.session() as connection:
            rows = connection.execute(
                f"""
                SELECT reports.*, users.username AS reviewer_username
                FROM reports
                LEFT JOIN users ON users.id = reports.reviewed_by
                {where}
                ORDER BY reports.timestamp DESC, reports.id DESC
                LIMIT ?
                """,
                parameters,
            ).fetchall()
        return [self._report_dict(row) for row in rows]

    def recent_reports(
        self, area: str | None, since: str, review_status: str | None = None
    ) -> list[dict[str, Any]]:
        clauses = ["timestamp >= ?"]
        parameters: list[Any] = [since]
        if area:
            clauses.append("area = ?")
            parameters.append(area)
        if review_status:
            clauses.append("review_status = ?")
            parameters.append(review_status)
        where = " AND ".join(clauses)
        with self.session() as connection:
            rows = connection.execute(
                f"""
                SELECT reports.*, users.username AS reviewer_username
                FROM reports
                LEFT JOIN users ON users.id = reports.reviewed_by
                WHERE {where}
                ORDER BY reports.timestamp DESC, reports.id DESC
                LIMIT 5000
                """,
                parameters,
            ).fetchall()
        return [self._report_dict(row) for row in rows]

    def list_alerts(self, area: str | None = None, limit: int = 50) -> list[dict[str, Any]]:
        query = """
            SELECT alerts.id, alerts.report_id, alerts.problem, alerts.risk_level,
                   alerts.area, alerts.reason, alerts.guidance, alerts.created_at,
                   alerts.delivery_channels, alerts.delivery_status
            FROM alerts
            JOIN reports ON reports.id = alerts.report_id
            WHERE reports.review_status = 'confirmed'
        """
        parameters: list[Any] = []
        if area:
            query += " AND alerts.area = ?"
            parameters.append(area)
        query += " ORDER BY alerts.created_at DESC, alerts.id DESC LIMIT ?"
        parameters.append(limit)
        with self.session() as connection:
            rows = connection.execute(query, parameters).fetchall()
        return [self._alert_dict(row) for row in rows]

    def get_ivr_session(self, session_id: str) -> dict[str, Any] | None:
        with self.session() as connection:
            row = connection.execute(
                "SELECT * FROM ivr_sessions WHERE session_id = ?", (session_id,)
            ).fetchone()
        return dict(row) if row else None

    def register_callback_event(
        self,
        callback_key: str,
        session_id: str,
        is_active: str | None,
        received_at: str,
    ) -> bool:
        with self.session() as connection:
            try:
                connection.execute(
                    """
                    INSERT INTO ivr_callback_events
                        (callback_key, session_id, is_active, received_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (callback_key, session_id, is_active, received_at),
                )
                return True
            except sqlite3.IntegrityError:
                return False

    def list_ivr_sessions(self, limit: int = 100) -> list[dict[str, Any]]:
        with self.session() as connection:
            rows = connection.execute(
                """
                SELECT * FROM ivr_sessions
                ORDER BY updated_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
            return [dict(row) for row in rows]

    def list_ivr_interactions(
        self,
        session_id: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        clauses = ""
        parameters: list[Any] = []
        if session_id:
            clauses = "WHERE session_id = ?"
            parameters.append(session_id)
        parameters.append(limit)
        with self.session() as connection:
            rows = connection.execute(
                f"""
                SELECT * FROM ivr_interactions
                {clauses}
                ORDER BY created_at DESC
                LIMIT ?
                """,
                parameters,
            ).fetchall()
            return [dict(row) for row in rows]

    def save_ivr_session(self, session: dict[str, Any]) -> None:
        with self.session() as connection:
            connection.execute(
                """
                INSERT INTO ivr_sessions
                    (session_id, state, selected_problem, selected_severity, selected_area,
                     caller_number, language, source, call_status, started_at, ended_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(session_id) DO UPDATE SET
                    state = excluded.state,
                    selected_problem = excluded.selected_problem,
                    selected_severity = excluded.selected_severity,
                    selected_area = excluded.selected_area,
                    caller_number = COALESCE(excluded.caller_number, ivr_sessions.caller_number),
                    language = COALESCE(excluded.language, ivr_sessions.language),
                    source = excluded.source,
                    call_status = excluded.call_status,
                    started_at = COALESCE(ivr_sessions.started_at, excluded.started_at),
                    ended_at = excluded.ended_at,
                    updated_at = excluded.updated_at
                """,
                (
                    session["session_id"],
                    session["state"],
                    session.get("selected_problem"),
                    session.get("selected_severity"),
                    session.get("selected_area"),
                    session.get("caller_number"),
                    session.get("language"),
                    session.get("source", "simulator"),
                    session.get("call_status", "active"),
                    session.get("started_at"),
                    session.get("ended_at"),
                    session["updated_at"],
                ),
            )

    def log_ivr_interaction(
        self,
        *,
        session_id: str,
        state_before: str | None,
        digit: str | None,
        state_after: str,
        response: str,
        report_id: int | None = None,
        source: str = "simulator",
        caller_number: str | None = None,
        callback_key: str | None = None,
        created_at: str,
    ) -> None:
        with self.session() as connection:
            connection.execute(
                """
                INSERT INTO ivr_interactions
                    (session_id, state_before, digit, state_after, response, report_id, source,
                     caller_number, callback_key, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    session_id,
                    state_before,
                    digit,
                    state_after,
                    response,
                    report_id,
                    source,
                    caller_number,
                    callback_key,
                    created_at,
                ),
            )

    @staticmethod
    def _report_dict(row: sqlite3.Row) -> dict[str, Any]:
        report = dict(row)
        report["reviewed_by"] = report.pop("reviewer_username", None)
        report["risk_reasons"] = json.loads(report["risk_reasons"])
        report["alert_generated"] = bool(report["alert_generated"])
        report["is_sample"] = bool(report["is_sample"])
        report["image_available"] = bool(report["image_path"])
        report["problem"] = report["reported_problem"] or report["predicted_problem"]
        report["image_url"] = f"/api/reports/{report['id']}/image" if report["image_path"] else None
        return report

    @staticmethod
    def _alert_dict(row: sqlite3.Row) -> dict[str, Any]:
        alert = dict(row)
        alert["delivery_channels"] = json.loads(alert["delivery_channels"])
        return alert

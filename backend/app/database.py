import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator


SCHEMA = """
PRAGMA foreign_keys = ON;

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
    is_sample INTEGER NOT NULL DEFAULT 0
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
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS treatment_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_code TEXT NOT NULL UNIQUE,
    secret_hash TEXT NOT NULL,
    problem TEXT NOT NULL,
    area TEXT NOT NULL,
    started_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('active', 'improving', 'stalled', 'worsening', 'recovered', 'closed')),
    recovered_at TEXT,
    is_sample INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_treatment_cases_code
    ON treatment_cases(case_code);
CREATE INDEX IF NOT EXISTS idx_treatment_cases_status_area
    ON treatment_cases(status, area);

CREATE TABLE IF NOT EXISTS case_checkins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER NOT NULL REFERENCES treatment_cases(id) ON DELETE CASCADE,
    image_path TEXT NOT NULL,
    taken_at TEXT NOT NULL,
    ai_status TEXT NOT NULL,
    predicted_problem TEXT,
    confidence REAL,
    damage_fraction REAL NOT NULL,
    severity TEXT NOT NULL,
    new_spots INTEGER NOT NULL DEFAULT 0,
    infected_parts_removed INTEGER NOT NULL DEFAULT 0,
    actions_taken TEXT NOT NULL DEFAULT '[]',
    note TEXT,
    photo_stats TEXT
);

CREATE INDEX IF NOT EXISTS idx_case_checkins_case_taken
    ON case_checkins(case_id, taken_at, id);
"""


class Database:
    def __init__(self, path: str | Path, database_url: str | None = None):
        if database_url:
            scheme, _, location = database_url.partition("://")
            normalized = scheme.lower()
            if normalized == "sqlite":
                if location in {":memory:", ""}:
                    self.path = ":memory:"
                else:
                    cleaned = location.lstrip("/")
                    self.path = cleaned if cleaned else ":memory:"
            else:
                raise RuntimeError(
                    f"FLORAGUARD_DATABASE_URL scheme {normalized!r} requires the "
                    "SQLAlchemy/MySQL data layer, which is not implemented in this "
                    "release. Configure FLORAGUARD_DATABASE_PATH for the supported "
                    "SQLite storage; see README for the documented MySQL migration path."
                )
        else:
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
        with self.session() as connection:
            connection.executescript(SCHEMA)
            self._ensure_column(connection, "treatment_cases", "recovered_at", "TEXT")
            self._ensure_column(connection, "case_checkins", "ai_status", "TEXT NOT NULL DEFAULT 'unavailable'")
            self._ensure_column(connection, "case_checkins", "photo_stats", "TEXT")

    @staticmethod
    def _ensure_column(
        connection: sqlite3.Connection, table: str, column: str, definition: str
    ) -> None:
        existing = {
            row["name"]
            for row in connection.execute(f"PRAGMA table_info({table})").fetchall()
        }
        if column not in existing:
            connection.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")

    def health(self) -> bool:
        with self.session() as connection:
            connection.execute("SELECT 1").fetchone()
        return True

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
                    risk_level, risk_score, risk_reasons, alert_generated, is_sample
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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

    def get_report(self, report_id: int) -> dict[str, Any] | None:
        with self.session() as connection:
            row = connection.execute(
                "SELECT * FROM reports WHERE id = ?", (report_id,)
            ).fetchone()
        return self._report_dict(row) if row else None

    def list_reports(
        self,
        area: str | None = None,
        input_channel: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        clauses: list[str] = []
        parameters: list[Any] = []
        if area:
            clauses.append("area = ?")
            parameters.append(area)
        if input_channel:
            clauses.append("input_channel = ?")
            parameters.append(input_channel)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        parameters.append(limit)
        with self.session() as connection:
            rows = connection.execute(
                f"SELECT * FROM reports {where} ORDER BY timestamp DESC, id DESC LIMIT ?",
                parameters,
            ).fetchall()
        return [self._report_dict(row) for row in rows]

    def recent_reports(self, area: str | None, since: str) -> list[dict[str, Any]]:
        query = "SELECT * FROM reports WHERE timestamp >= ?"
        parameters: list[Any] = [since]
        if area:
            query += " AND area = ?"
            parameters.append(area)
        query += " ORDER BY timestamp DESC, id DESC LIMIT 5000"
        with self.session() as connection:
            rows = connection.execute(
                query,
                parameters,
            ).fetchall()
        return [self._report_dict(row) for row in rows]

    def list_alerts(self, area: str | None = None, limit: int = 50) -> list[dict[str, Any]]:
        query = """
            SELECT id, report_id, problem, risk_level, area, reason, guidance,
                   created_at, delivery_channels, delivery_status
            FROM alerts
        """
        parameters: list[Any] = []
        if area:
            query += " WHERE area = ?"
            parameters.append(area)
        query += " ORDER BY created_at DESC, id DESC LIMIT ?"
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

    def save_ivr_session(self, session: dict[str, Any]) -> None:
        with self.session() as connection:
            connection.execute(
                """
                INSERT INTO ivr_sessions
                    (session_id, state, selected_problem, selected_severity, selected_area, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(session_id) DO UPDATE SET
                    state = excluded.state,
                    selected_problem = excluded.selected_problem,
                    selected_severity = excluded.selected_severity,
                    selected_area = excluded.selected_area,
                    updated_at = excluded.updated_at
                """,
                (
                    session["session_id"],
                    session["state"],
                    session.get("selected_problem"),
                    session.get("selected_severity"),
                    session.get("selected_area"),
                    session["updated_at"],
                ),
            )

    @staticmethod
    def _report_dict(row: sqlite3.Row) -> dict[str, Any]:
        report = dict(row)
        report["risk_reasons"] = json.loads(report["risk_reasons"])
        report["alert_generated"] = bool(report["alert_generated"])
        report["is_sample"] = bool(report["is_sample"])
        report["image_available"] = bool(report["image_path"])
        report["problem"] = report["reported_problem"] or report["predicted_problem"]
        report["image_url"] = (
            f"/uploads/{Path(report['image_path']).name}" if report["image_path"] else None
        )
        return report

    @staticmethod
    def _alert_dict(row: sqlite3.Row) -> dict[str, Any]:
        alert = dict(row)
        alert["delivery_channels"] = json.loads(alert["delivery_channels"])
        return alert

    def create_case(
        self,
        case_data: dict[str, Any],
        initial_checkin: dict[str, Any],
    ) -> dict[str, Any]:
        with self.session() as connection:
            cursor = connection.execute(
                """
                INSERT INTO treatment_cases (
                    case_code, secret_hash, problem, area, started_at, status, recovered_at, is_sample
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    case_data["case_code"],
                    case_data["secret_hash"],
                    case_data["problem"],
                    case_data["area"],
                    case_data["started_at"],
                    case_data["status"],
                    case_data.get("recovered_at"),
                    int(case_data.get("is_sample", False)),
                ),
            )
            case_id = int(cursor.lastrowid)
            connection.execute(
                """
                INSERT INTO case_checkins (
                    case_id, image_path, taken_at, ai_status, predicted_problem, confidence,
                    damage_fraction, severity, new_spots, infected_parts_removed,
                    actions_taken, note, photo_stats
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    case_id,
                    initial_checkin["image_path"],
                    initial_checkin["taken_at"],
                    initial_checkin["ai_status"],
                    initial_checkin.get("predicted_problem"),
                    initial_checkin.get("confidence"),
                    float(initial_checkin["damage_fraction"]),
                    initial_checkin["severity"],
                    int(bool(initial_checkin.get("new_spots", False))),
                    int(bool(initial_checkin.get("infected_parts_removed", False))),
                    json.dumps(initial_checkin.get("actions_taken", [])),
                    initial_checkin.get("note"),
                    json.dumps(initial_checkin.get("photo_stats"))
                    if initial_checkin.get("photo_stats") is not None
                    else None,
                ),
            )
        case = self.get_case_by_code(case_data["case_code"], include_secret_hash=True)
        assert case is not None
        return case

    def get_case_by_code(
        self, case_code: str, include_secret_hash: bool = False
    ) -> dict[str, Any] | None:
        with self.session() as connection:
            row = connection.execute(
                "SELECT * FROM treatment_cases WHERE case_code = ?",
                (case_code,),
            ).fetchone()
            if not row:
                return None
            checkin_rows = connection.execute(
                """
                SELECT * FROM case_checkins
                WHERE case_id = ?
                ORDER BY taken_at ASC, id ASC
                """,
                (row["id"],),
            ).fetchall()
        case = dict(row)
        case["is_sample"] = bool(case["is_sample"])
        if not include_secret_hash:
            case.pop("secret_hash", None)
        case["checkins"] = [self._checkin_dict(item) for item in checkin_rows]
        return case

    def add_case_checkin(
        self,
        case_id: int,
        case_code: str,
        checkin: dict[str, Any],
    ) -> dict[str, Any]:
        with self.session() as connection:
            connection.execute(
                """
                INSERT INTO case_checkins (
                    case_id, image_path, taken_at, ai_status, predicted_problem, confidence,
                    damage_fraction, severity, new_spots, infected_parts_removed,
                    actions_taken, note, photo_stats
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    case_id,
                    checkin["image_path"],
                    checkin["taken_at"],
                    checkin["ai_status"],
                    checkin.get("predicted_problem"),
                    checkin.get("confidence"),
                    float(checkin["damage_fraction"]),
                    checkin["severity"],
                    int(bool(checkin.get("new_spots", False))),
                    int(bool(checkin.get("infected_parts_removed", False))),
                    json.dumps(checkin.get("actions_taken", [])),
                    checkin.get("note"),
                    json.dumps(checkin.get("photo_stats"))
                    if checkin.get("photo_stats") is not None
                    else None,
                ),
            )
        updated = self.get_case_by_code(case_code)
        assert updated is not None
        return updated

    def update_case_status(
        self,
        case_id: int,
        status: str,
        recovered_at: str | None = None,
    ) -> None:
        with self.session() as connection:
            connection.execute(
                """
                UPDATE treatment_cases
                SET status = ?, recovered_at = ?
                WHERE id = ?
                """,
                (status, recovered_at, case_id),
            )

    def delete_case_by_code(self, case_code: str) -> list[str]:
        with self.session() as connection:
            row = connection.execute(
                "SELECT id FROM treatment_cases WHERE case_code = ?",
                (case_code,),
            ).fetchone()
            if not row:
                return []
            case_id = int(row["id"])
            image_rows = connection.execute(
                "SELECT image_path FROM case_checkins WHERE case_id = ?",
                (case_id,),
            ).fetchall()
            image_paths = [
                str(item["image_path"])
                for item in image_rows
                if item["image_path"]
            ]
            for image_path in image_paths:
                connection.execute(
                    "UPDATE reports SET image_path = NULL WHERE image_path = ?",
                    (image_path,),
                )
            connection.execute(
                "DELETE FROM treatment_cases WHERE id = ?",
                (case_id,),
            )
            return image_paths

    def list_cases_for_summary(self) -> list[dict[str, Any]]:
        with self.session() as connection:
            rows = connection.execute(
                """
                SELECT id, problem, area, started_at, status, recovered_at, is_sample
                FROM treatment_cases
                ORDER BY started_at DESC, id DESC
                """
            ).fetchall()
        return [
            {
                "id": int(row["id"]),
                "problem": row["problem"],
                "area": row["area"],
                "started_at": row["started_at"],
                "status": row["status"],
                "recovered_at": row["recovered_at"],
                "is_sample": bool(row["is_sample"]),
            }
            for row in rows
        ]

    @staticmethod
    def _checkin_dict(row: sqlite3.Row) -> dict[str, Any]:
        item = dict(row)
        item["new_spots"] = bool(item["new_spots"])
        item["infected_parts_removed"] = bool(item["infected_parts_removed"])
        item["actions_taken"] = json.loads(item["actions_taken"] or "[]")
        item["photo_stats"] = (
            json.loads(item["photo_stats"]) if item.get("photo_stats") else None
        )
        item["image_url"] = (
            f"/uploads/{Path(item['image_path']).name}" if item.get("image_path") else None
        )
        return item

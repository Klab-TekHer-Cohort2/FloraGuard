from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ReportResponse(BaseModel):
    id: int
    input_channel: Literal["SMARTPHONE", "USSD", "IVR"]
    image_url: str | None
    image_available: bool
    ai_status: str
    predicted_problem: str | None
    reported_problem: str | None
    problem: str | None
    severity: str
    confidence: float | None
    area: str
    timestamp: str
    weather_status: str
    temperature: float | None
    humidity: float | None
    weather_timestamp: str | None
    risk_level: str
    risk_score: int
    risk_reasons: list[str]
    alert_generated: bool
    is_sample: bool

    model_config = ConfigDict(from_attributes=True)


class AlertResponse(BaseModel):
    id: int
    report_id: int
    problem: str
    risk_level: str
    area: str
    reason: str
    guidance: str
    created_at: str
    delivery_channels: list[str]
    delivery_status: str


class RiskResponse(BaseModel):
    area: str
    problem: str | None
    risk_level: str
    risk_score: int
    reasons: list[str]
    report_count: int
    window_days: int
    weather_status: str
    temperature: float | None
    humidity: float | None
    weather_timestamp: str | None = None
    last_report_at: str | None = None
    calculated_at: str
    prototype_notice: str


class USSDRequest(BaseModel):
    session_id: str = Field(min_length=1, max_length=128)
    text: str = Field(default="", max_length=100)
    area: str | None = Field(default=None, max_length=100)


class IVRRequest(BaseModel):
    session_id: str = Field(min_length=1, max_length=128)
    digit: str | None = Field(default=None, pattern=r"^[0-9]$")
    area: str | None = Field(default=None, max_length=100)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)


class CaseCheckinResponse(BaseModel):
    id: int
    image_url: str | None
    taken_at: str
    ai_status: str
    predicted_problem: str | None
    confidence: float | None
    damage_fraction: float
    severity: str
    new_spots: bool
    infected_parts_removed: bool
    actions_taken: list[str]
    note: str | None
    photo_stats: dict[str, float] | None = None


class RecoveryAdviceLocale(BaseModel):
    steps: list[str]
    agronomist_referral: str
    signs_of_recovery: list[str]


class RecoveryAdviceResponse(BaseModel):
    problem: str
    review_status: str
    recommended_recheck_window_days: list[int]
    recommended_recheck_days: int
    en: RecoveryAdviceLocale
    rw: RecoveryAdviceLocale


class CaseResponse(BaseModel):
    id: int
    case_code: str
    problem: str
    area: str
    started_at: str
    status: Literal["active", "improving", "stalled", "worsening", "recovered", "closed"]
    recovered_at: str | None = None
    is_sample: bool
    baseline_damage_fraction: float
    current_damage_fraction: float
    measurable: bool
    healing_percent: float | None
    healing_message: str
    damage_change_fraction: float
    reliability: Literal["low", "moderate"]
    reliability_reasons: list[str]
    notice: str
    next_check_due: str | None
    recovery_threshold: float
    advice: RecoveryAdviceResponse
    checkins: list[CaseCheckinResponse]
    change_direction: str | None = None
    change_summary: str | None = None
    possibly_resolved: bool = False
    expert_review_requested: bool = False
    report_created: bool | None = None
    problem_change_detected: bool | None = None
    initial_report_id: int | None = None


class CaseCreateResponse(CaseResponse):
    secret: str


class CaseDeleteResponse(BaseModel):
    deleted: bool
    case_code: str


class RecoverySummaryResponse(BaseModel):
    total_cases: int
    active_cases: int
    status_counts: dict[str, int]
    status_percentages: dict[str, float]
    median_days_to_recovered: float | None
    counts_by_problem: dict[str, int]
    counts_by_zone: dict[str, int]
    contains_sample_data: bool
    prototype_notice: str

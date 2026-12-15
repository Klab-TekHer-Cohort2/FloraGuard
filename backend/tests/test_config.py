import pytest

from app.config import Settings


@pytest.mark.parametrize("value", ["true", "1", "yes", "on"])
def test_ai_enabled_accepts_explicit_true_values(monkeypatch, value):
    monkeypatch.setenv("FLORAGUARD_AI_ENABLED", value)

    assert Settings.from_env().ai_enabled is True


@pytest.mark.parametrize("value", ["false", "0", "no", "off"])
def test_ai_enabled_accepts_explicit_false_values(monkeypatch, value):
    monkeypatch.setenv("FLORAGUARD_AI_ENABLED", value)

    assert Settings.from_env().ai_enabled is False


def test_ai_enabled_defaults_to_false(monkeypatch):
    monkeypatch.delenv("FLORAGUARD_AI_ENABLED", raising=False)

    assert Settings.from_env().ai_enabled is False


def test_ai_enabled_rejects_invalid_values(monkeypatch):
    monkeypatch.setenv("FLORAGUARD_AI_ENABLED", "maybe")

    with pytest.raises(ValueError, match="FLORAGUARD_AI_ENABLED must be a boolean"):
        Settings.from_env()


def test_postgresql_database_url_is_not_silently_accepted(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:password@localhost/floraguard")

    with pytest.raises(ValueError, match="PostgreSQL is documented"):
        Settings.from_env()


def test_https_and_log_level_configuration_are_loaded(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("FLORAGUARD_DATABASE_URL", raising=False)
    monkeypatch.setenv("FLORAGUARD_REQUIRE_HTTPS", "true")
    monkeypatch.setenv("LOG_LEVEL", "warning")

    settings = Settings.from_env()
    assert settings.require_https is True
    assert settings.log_level == "WARNING"

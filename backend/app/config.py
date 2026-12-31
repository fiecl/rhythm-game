from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://rhythm:rhythm_dev_password@db:5432/rhythm"
    storage_dir: str = "/storage"
    cors_origins: str = "http://localhost:4200"
    jwt_secret: str = "change-me-in-prod-this-is-only-for-dev"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 14  # 14 days

    class Config:
        env_file = ".env"
        case_sensitive = False


settings = Settings()

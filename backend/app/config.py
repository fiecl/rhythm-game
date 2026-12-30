from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://rhythm:rhythm_dev_password@db:5432/rhythm"
    storage_dir: str = "/storage"
    cors_origins: str = "http://localhost:4200"

    class Config:
        env_file = ".env"
        case_sensitive = False


settings = Settings()

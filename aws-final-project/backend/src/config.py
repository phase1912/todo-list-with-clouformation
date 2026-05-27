from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    port: int = 8000
    db_host: str = "postgres"
    db_port: int = 5432
    db_name: str = "appdb"
    db_user: str = "appuser"
    db_password: str = "apppassword"
    db_ssl: bool = False
    cors_origin: str = "http://localhost:8080"


settings = Settings()

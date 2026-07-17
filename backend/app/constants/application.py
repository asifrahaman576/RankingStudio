# Application constants for RankingStudio
import os

APP_NAME = "RankingStudio"
SCHEMA_VERSION = 1
ENV = os.getenv("ENV", "development")
LOG_FORMAT = "[%(asctime)s] [%(levelname)s] [%(name)s] (%(filename)s:%(lineno)d): %(message)s"

import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from app.utils.config import settings
from app.utils.logger import logger

# Use settings.db_file resolved by configuration loader
db_file = settings.db_file
os.makedirs(db_file.parent, exist_ok=True)

# Rebuild absolute sqlite connection URL
db_url = f"sqlite:///{db_file.as_posix()}"

logger.info(f"Connecting database engine to path: {db_file}")

engine = create_engine(
    db_url,
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

import logging
import os
import sys
from datetime import datetime
from app.utils.config import settings

def setup_logger() -> logging.Logger:
    log_dir = settings.logs_dir
    # Ensure logs directory exists
    os.makedirs(log_dir, exist_ok=True)
    
    # Calculate today's log filename: YYYY-MM-DD.log
    today_str = datetime.now().strftime("%Y-%m-%d")
    log_file = log_dir / f"{today_str}.log"
    
    logger = logging.getLogger("RankingStudio")
    logger.setLevel(logging.INFO)
    
    # Prevent duplicate handlers
    if logger.handlers:
        return logger
        
    formatter = logging.Formatter(
        "[%(asctime)s] [%(levelname)s] [%(name)s] (%(filename)s:%(lineno)d): %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S"
    )
    
    # Stream Handler (Console)
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setLevel(logging.INFO)
    console_handler.setFormatter(formatter)
    logger.addHandler(console_handler)
    
    # File Handler for daily logs
    try:
        file_handler = logging.FileHandler(log_file, encoding="utf-8")
        file_handler.setLevel(logging.INFO)
        file_handler.setFormatter(formatter)
        logger.addHandler(file_handler)
    except Exception as e:
        print(f"Failed to create file handler for log file: {e}")
        
    return logger

logger = setup_logger()

from sqlalchemy import inspect, text
from app.utils.logger import logger

def run_db_migrations(engine):
    inspector = inspect(engine)
    table_names = inspector.get_table_names()
    
    # 1. Migrations check for download_job
    if "download_job" in table_names:
        columns = [col["name"] for col in inspector.get_columns("download_job")]
        if "source_url" not in columns:
            logger.info("Database Schema mismatch: 'source_url' column is missing in 'download_job'. Upgrading...")
            try:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE download_job ADD COLUMN source_url VARCHAR;"))
                logger.info("Database migration completed: 'source_url' column successfully added to 'download_job'.")
            except Exception as e:
                logger.error(f"Failed to perform database migration on download_job: {e}")
                
    # 2. Migrations check for render_job
    if "render_job" in table_names:
        columns = [col["name"] for col in inspector.get_columns("render_job")]
        if "cancel_requested" not in columns:
            logger.info("Database Schema mismatch: 'cancel_requested' column is missing in 'render_job'. Upgrading...")
            try:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE render_job ADD COLUMN cancel_requested BOOLEAN DEFAULT 0;"))
                logger.info("Database migration completed: 'cancel_requested' column successfully added to 'render_job'.")
            except Exception as e:
                logger.error(f"Failed to perform database migration on render_job (cancel_requested): {e}")
                
        if "ffmpeg_command" not in columns:
            logger.info("Database Schema mismatch: 'ffmpeg_command' column is missing in 'render_job'. Upgrading...")
            try:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE render_job ADD COLUMN ffmpeg_command VARCHAR;"))
                logger.info("Database migration completed: 'ffmpeg_command' column successfully added to 'render_job'.")
            except Exception as e:
                logger.error(f"Failed to perform database migration on render_job (ffmpeg_command): {e}")

        # Check and migrate detailed progress columns
        progress_cols = {
            "elapsed_seconds": "FLOAT DEFAULT 0.0",
            "remaining_seconds": "FLOAT DEFAULT 0.0",
            "fps": "FLOAT DEFAULT 0.0",
            "speed": "FLOAT DEFAULT 0.0",
            "frame": "INTEGER DEFAULT 0",
            "bitrate": "VARCHAR DEFAULT '0k'"
        }
        for col_name, col_def in progress_cols.items():
            if col_name not in columns:
                logger.info(f"Database Schema mismatch: '{col_name}' column is missing in 'render_job'. Upgrading...")
                try:
                    with engine.begin() as conn:
                        conn.execute(text(f"ALTER TABLE render_job ADD COLUMN {col_name} {col_def};"))
                    logger.info(f"Database migration completed: '{col_name}' column successfully added to 'render_job'.")
                except Exception as e:
                    logger.error(f"Failed to perform database migration on render_job ({col_name}): {e}")

        # Extended progress fields (nullable)
        extended_progress_cols = {
            "eta_seconds": "FLOAT",
            "current_clip_index": "INTEGER",
            "total_clip_count": "INTEGER",
            "current_stage_index": "INTEGER",
            "total_stages": "INTEGER",
        }
        for col_name, col_def in extended_progress_cols.items():
            if col_name not in columns:
                logger.info(f"Database Schema: Adding extended progress column '{col_name}' to 'render_job'...")
                try:
                    with engine.begin() as conn:
                        conn.execute(text(f"ALTER TABLE render_job ADD COLUMN {col_name} {col_def};"))
                    logger.info(f"Database migration completed: '{col_name}' added to 'render_job'.")
                except Exception as e:
                    logger.error(f"Failed to migrate render_job ({col_name}): {e}")
    else:
        logger.info("Database tables not found. Base.metadata.create_all will compile them next.")

    # 3. Migration for asset_cache.session_id
    if "asset_cache" in table_names:
        columns = [col["name"] for col in inspector.get_columns("asset_cache")]
        if "session_id" not in columns:
            logger.info("Database Schema: Adding 'session_id' column to 'asset_cache'...")
            try:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE asset_cache ADD COLUMN session_id VARCHAR;"))
                logger.info("Database migration completed: 'session_id' added to 'asset_cache'.")
            except Exception as e:
                logger.error(f"Failed to migrate asset_cache (session_id): {e}")

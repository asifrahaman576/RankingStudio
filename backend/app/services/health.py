import os
import subprocess
import shutil
from datetime import datetime
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.utils.config import settings

class HealthChecker:
    def check_ffmpeg(self) -> dict:
        ffmpeg_bin = settings.ffmpeg_path
        path = shutil.which(ffmpeg_bin) or ffmpeg_bin
        try:
            res = subprocess.run(
                [path, "-version"], 
                stdout=subprocess.PIPE, 
                stderr=subprocess.PIPE, 
                text=True, 
                timeout=5,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0
            )
            if res.returncode == 0:
                version_line = res.stdout.split('\n')[0] if res.stdout else "unknown version"
                return {"status": "ok", "details": version_line}
            return {"status": "error", "details": f"FFmpeg exited with code {res.returncode}"}
        except Exception as e:
            return {"status": "error", "details": str(e)}

    def check_yt_dlp(self) -> dict:
        yt_dlp_bin = settings.yt_dlp_path
        path = shutil.which(yt_dlp_bin) or yt_dlp_bin
        try:
            res = subprocess.run(
                [path, "--version"], 
                stdout=subprocess.PIPE, 
                stderr=subprocess.PIPE, 
                text=True, 
                timeout=5,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0
            )
            if res.returncode == 0:
                version = res.stdout.strip()
                return {"status": "ok", "details": f"yt-dlp version {version}"}
            return {"status": "error", "details": f"yt-dlp exited with code {res.returncode}"}
        except Exception as e:
            return {"status": "error", "details": str(e)}

    def check_sqlite(self, db: Session) -> dict:
        try:
            res = db.execute(text("SELECT 1")).scalar()
            if res == 1:
                return {"status": "ok", "details": "SQLite connection active"}
            return {"status": "error", "details": "Unexpected query output"}
        except Exception as e:
            return {"status": "error", "details": str(e)}

    def check_logger(self) -> dict:
        try:
            today_str = datetime.now().strftime("%Y-%m-%d")
            log_file = settings.logs_dir / f"{today_str}.log"
            if log_file.exists():
                if os.access(log_file, os.W_OK):
                    return {"status": "ok", "details": f"Daily log file active: {log_file.name}"}
                return {"status": "error", "details": f"Log file not writable: {log_file.name}"}
            return {"status": "error", "details": f"Log file not found: {log_file.name}"}
        except Exception as e:
            return {"status": "error", "details": str(e)}

    def check_runtime_dirs(self) -> dict:
        dirs = settings.get_runtime_directories()
        status = {}
        all_ok = True
        missing = []
        for folder in dirs:
            rel_name = folder.relative_to(settings.project_root).as_posix()
            if folder.exists() and folder.is_dir():
                status[rel_name] = "ok"
            else:
                status[rel_name] = "missing"
                all_ok = False
                missing.append(rel_name)
        
        return {
            "status": "ok" if all_ok else "error",
            "details": "All directories present" if all_ok else f"Missing: {', '.join(missing)}",
            "directories": status
        }

    def run_all_checks(self, db: Session) -> dict:
        ffmpeg_res = self.check_ffmpeg()
        yt_dlp_res = self.check_yt_dlp()
        sqlite_res = self.check_sqlite(db)
        logger_res = self.check_logger()
        dirs_res = self.check_runtime_dirs()
        
        all_healthy = (
            ffmpeg_res["status"] == "ok" and
            yt_dlp_res["status"] == "ok" and
            sqlite_res["status"] == "ok" and
            logger_res["status"] == "ok" and
            dirs_res["status"] == "ok"
        )
        
        return {
            "status": "healthy" if all_healthy else "unhealthy",
            "components": {
                "ffmpeg": ffmpeg_res,
                "ytDlp": yt_dlp_res,
                "sqlite": sqlite_res,
                "logger": logger_res,
                "directories": dirs_res
            }
        }

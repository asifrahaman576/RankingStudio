import os
import hashlib
import json
import time
import threading
from pathlib import Path
from PIL import Image, ImageDraw
from app.utils.config import settings
from app.utils.logger import logger
from app.utils.files import safe_unlink
from app.constants.editor import CANVAS_WIDTH, CANVAS_HEIGHT
from app.templates.registry import get_template

# Cache management thresholds
_CACHE_MAX_AGE_DAYS = 30
_CACHE_MAX_SIZE_MB = 500

class OverlayService:
    def __init__(self):
        # ════════════════════════════════════════════════════════════════════
        # CRITICAL SAFETY NOTE:
        # The overlays cache directory is created here at startup. However, the
        # lifespan manager calls _clear_runtime_cache() which deletes it immediately
        # after initialization. To prevent FileNotFoundError at render time,
        # self.cache_dir.mkdir(parents=True, exist_ok=True) is called inline inside
        # each generate_* overlay method right before saving the PIL image.
        # ════════════════════════════════════════════════════════════════════
        self.cache_dir = settings.project_root / "runtime" / "cache" / "overlays"
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.temp_dir = settings.project_root / "runtime" / "temp"
        self.temp_dir.mkdir(parents=True, exist_ok=True)

        self.font_dir = settings.project_root / "assets" / "fonts"
        self.font_dir.mkdir(parents=True, exist_ok=True)
        self._subtitle_call_counter = 0
        # ════════════════════════════════════════════════════════════════════
        # FIXED: Added thread lock for counter
        # ════════════════════════════════════════════════════════════════════
        self._counter_lock = threading.Lock()
        # ════════════════════════════════════════════════════════════════════
        # END OF FIXED
        # ════════════════════════════════════════════════════════════════════

    def run_cache_cleanup(self):
        thread = threading.Thread(
            target=self._run_cache_cleanup_impl,
            name="OverlayCacheCleanup",
            daemon=True
        )
        thread.start()

    def _run_cache_cleanup_impl(self):
        logger.info("Overlay Cache Cleanup Started...")
        try:
            if not self.cache_dir.exists():
                logger.debug(f"Overlay cache directory '{self.cache_dir.as_posix()}' is absent on first run. Re-creating it.")
                self.cache_dir.mkdir(parents=True, exist_ok=True)
                logger.info("Overlay cache directory initialized successfully.")
                return

            now = time.time()
            max_age_seconds = _CACHE_MAX_AGE_DAYS * 86400
            max_size_bytes = _CACHE_MAX_SIZE_MB * 1024 * 1024

            png_files = sorted(
                [f for f in self.cache_dir.iterdir() if f.is_file() and f.suffix == ".png"],
                key=lambda f: f.stat().st_mtime
            )

            total_size = sum(f.stat().st_size for f in png_files)
            removed = 0

            for f in png_files:
                should_remove = False
                age = now - f.stat().st_mtime
                if age > max_age_seconds:
                    should_remove = True
                elif total_size > max_size_bytes:
                    should_remove = True

                if should_remove:
                    size = f.stat().st_size
                    if safe_unlink(f):
                        total_size -= size
                        removed += 1

            if removed > 0:
                logger.info(f"Overlay Cache Cleanup: Removed {removed} cached PNG assets.")
        except Exception as e:
            logger.error(f"Overlay Cache Cleanup encountered error: {e}")

    def _get_cached_path(self, prefix: str, props: dict) -> Path:
        props_json = json.dumps(props, sort_keys=True)
        sha256 = hashlib.sha256(props_json.encode("utf-8")).hexdigest()
        return self.cache_dir / f"{prefix}_{sha256}.png"

    def generate_header_overlay(self, header_data: dict) -> Path:
        template_id = header_data.get("templateId", "CLASSIC")
        text_raw = header_data.get("text", "TOP 5\nSELECTIONS VIDEOS").upper()
        shadow = header_data.get("shadow", True)
        highlight_words = header_data.get("highlightWords", [])
        accent_color = header_data.get("accentColor", "#00E5FF")

        props = {
            "templateId": template_id,
            "text": text_raw,
            "shadow": shadow,
            "highlightWords": highlight_words,
            "accentColor": accent_color
        }
        cached_path = self._get_cached_path("header", props)

        if cached_path.exists():
            logger.info(f"Overlay Cache Reused: {cached_path.name}")
            return cached_path

        logger.info(f"Overlay Cache Miss: Dispatching header drawing to {template_id}...")
        img = Image.new("RGBA", (CANVAS_WIDTH, CANVAS_HEIGHT), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)

        template = get_template(template_id)
        font_path = self._resolve_font(template.get_font_name(), "bold")

        template.render(draw, "header", header_data, font_path)

        self.cache_dir.mkdir(parents=True, exist_ok=True)
        img.save(cached_path.as_posix(), "PNG")
        logger.info(f"Overlay Cache Created: {cached_path.name}")
        return cached_path

    def generate_badge_overlay(self, badge_relative_path: str, rank: int, rank_appearance: dict) -> Path:
        template_id = rank_appearance.get("templateId", "CLASSIC")
        badge_style = rank_appearance.get("badgeStyle", "default")
        accent_color = rank_appearance.get("accentColor", "")
        visible = rank_appearance.get("visible", True)

        props = {
            "templateId": template_id,
            "badge_relative_path": badge_relative_path,
            "rank": rank,
            "badgeStyle": badge_style,
            "accentColor": accent_color,
            "visible": visible
        }
        cached_path = self._get_cached_path("badge", props)

        if cached_path.exists():
            logger.info(f"Overlay Cache Reused: {cached_path.name}")
            return cached_path

        logger.info(f"Overlay Cache Miss: Dispatching badge drawing to {template_id}...")
        img = Image.new("RGBA", (CANVAS_WIDTH, CANVAS_HEIGHT), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)

        template = get_template(template_id)
        font_path = self._resolve_font(template.get_font_name(), "bold")

        template.render(draw, "badge", {
            "rank": rank,
            "rank_appearance": rank_appearance
        }, font_path)

        self.cache_dir.mkdir(parents=True, exist_ok=True)
        img.save(cached_path.as_posix(), "PNG")
        logger.info(f"Overlay Cache Created: {cached_path.name}")
        return cached_path

    # ════════════════════════════════════════════════════════════════════
    # FIXED: generate_subtitle_overlay - now thread-safe
    # ════════════════════════════════════════════════════════════════════
    def generate_subtitle_overlay(self, text: str, subtitle_defaults: dict, rank_index: int = None) -> Path:
        template_id = subtitle_defaults.get("templateId", "CLASSIC")
        visible = subtitle_defaults.get("visible", True)
        ranking_list_visible = subtitle_defaults.get("rankingListVisible", False)

        if rank_index is not None:
            active_idx = rank_index
        else:
            with self._counter_lock:
                active_idx = self._subtitle_call_counter % 5
                self._subtitle_call_counter += 1

        props = {
            "templateId": template_id,
            "text": text,
            "visible": visible,
            "rankingListVisible": ranking_list_visible,
            "active_idx": active_idx
        }
        cached_path = self._get_cached_path("subtitle", props)

        if cached_path.exists():
            logger.info(f"Overlay Cache Reused: {cached_path.name}")
            return cached_path

        logger.info(f"Overlay Cache Miss: Dispatching subtitle drawing to {template_id}...")
        img = Image.new("RGBA", (CANVAS_WIDTH, CANVAS_HEIGHT), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)

        template = get_template(template_id)
        font_path = self._resolve_font(template.get_font_name(), "bold")

        template.render(draw, "subtitle", {
            "text": text,
            "rank_index": active_idx,
            "ranking_list_visible": ranking_list_visible,
            "subtitle_defaults": subtitle_defaults
        }, font_path)

        self.cache_dir.mkdir(parents=True, exist_ok=True)
        img.save(cached_path.as_posix(), "PNG")
        logger.info(f"Overlay Cache Created: {cached_path.name}")
        return cached_path
    # ════════════════════════════════════════════════════════════════════

    def generate_ranking_list_overlay(self, ranking_list: dict, slots: list, active_slot_id: str = "", rank_appearance: dict = None, playback_order: list = None) -> Path:
        template_id = ranking_list.get("templateId", "CLASSIC")
        r_appearance = rank_appearance or {}

        self._subtitle_call_counter = 0

        props = {
            "templateId": template_id,
            "slots": slots,
            "active_slot_id": active_slot_id,
            "rank_appearance": r_appearance,
            "playback_order": playback_order
        }
        cached_path = self._get_cached_path("ranking", props)

        if cached_path.exists():
            logger.info(f"Overlay Cache Reused: {cached_path.name}")
            return cached_path

        logger.info(f"Overlay Cache Miss: Dispatching ranking list drawing to {template_id}...")
        img = Image.new("RGBA", (CANVAS_WIDTH, CANVAS_HEIGHT), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)

        template = get_template(template_id)
        font_path = self._resolve_font(template.get_font_name(), "bold")

        template.render(draw, "ranking_list", {
            "active_slots": slots,
            "ranking_list": ranking_list,
            "active_slot_id": active_slot_id,
            "playback_order": playback_order,
            "accent_color": ranking_list.get("accentColor", "#FFD700"),
            "rank_appearance": r_appearance
        }, font_path)

        self.cache_dir.mkdir(parents=True, exist_ok=True)
        img.save(cached_path.as_posix(), "PNG")
        logger.info(f"Overlay Cache Created: {cached_path.name}")
        return cached_path

    def _resolve_font(self, font_name: str, weight: str) -> str:
        local_font_reg = self.font_dir / f"{font_name}-Regular.ttf"
        if local_font_reg.exists():
            return local_font_reg.as_posix()

        suffix = f"-{weight.capitalize()}" if weight.lower() != "regular" else ""
        local_font = self.font_dir / f"{font_name}{suffix}.ttf"
        if local_font.exists():
            return local_font.as_posix()

        fonts_to_try = [font_name, "Anton", "Impact", "arial"]
        for f_name in fonts_to_try:
            for sfx in [suffix, "-Regular", ""]:
                loc_f = self.font_dir / f"{f_name}{sfx}.ttf"
                if loc_f.exists():
                    return loc_f.as_posix()

            if os.name == 'nt':
                for sfx in [suffix.lower(), "-bold", "bd", ""]:
                    sys_f = Path("C:/Windows/Fonts") / f"{f_name.lower()}{sfx}.ttf"
                    if sys_f.exists():
                        return sys_f.as_posix()

        if os.name == 'nt':
            sys_font_fallback = Path("C:/Windows/Fonts/arialbd.ttf" if weight.lower() == "bold" else "C:/Windows/Fonts/arial.ttf")
            if sys_font_fallback.exists():
                return sys_font_fallback.as_posix()
        return "arial.ttf"
import os
import json
from app.utils.config import settings
from app.utils.logger import logger

class ThemeService:
    def __init__(self):
        self.templates_dir = settings.assets_templates

    def list_templates(self) -> list:
        templates = []
        if not self.templates_dir.exists():
            return templates
            
        for file in self.templates_dir.iterdir():
            if file.is_file() and file.suffix.lower() == ".json":
                try:
                    with open(file, "r", encoding="utf-8") as f:
                        data = json.load(f)
                        templates.append({
                            "name": data.get("name", file.stem),
                            "filename": file.name,
                            "preset": data
                        })
                except Exception as e:
                    logger.error(f"Error loading theme preset file {file.name}: {e}")
                    
        return templates

    def ensure_default_template(self):
        if not self.templates_dir.exists():
            os.makedirs(self.templates_dir, exist_ok=True)
            
        json_files = [f for f in self.templates_dir.iterdir() if f.is_file() and f.suffix.lower() == ".json"]
        if not json_files:
            default_preset = {
                "name": "Default Dark",
                "fonts": ["Inter", "Roboto"],
                "colors": {
                    "header": "#FFFFFF",
                    "subtitle": "#FFCC00",
                    "shadow": "#000000"
                },
                "badgePack": "default",
                "headerStyle": {
                    "font": "Inter",
                    "size": 36,
                    "weight": "bold",
                    "shadow": True,
                    "alignment": "center"
                },
                "subtitleStyle": {
                    "font": "Inter",
                    "size": 24,
                    "color": "#FFCC00",
                    "animation": "Pop + Bounce"
                },
                "safeArea": True,
                "musicVolume": 0.5
            }
            default_path = self.templates_dir / "default.json"
            try:
                with open(default_path, "w", encoding="utf-8") as f:
                    json.dump(default_preset, f, indent=2)
                logger.info("Default theme preset default.json created.")
            except Exception as e:
                logger.error(f"Failed to create default preset: {e}")

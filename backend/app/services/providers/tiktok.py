from app.services.providers.base import BaseProvider

class TikTokProvider(BaseProvider):
    @property
    def platform_name(self) -> str:
        return "TikTok"

    def matches(self, url: str) -> bool:
        url_lower = url.lower()
        return "tiktok.com" in url_lower

    def validate(self, url: str) -> bool:
        url_lower = url.lower()
        if "tiktok.com/" in url_lower:
            parts = url.split("tiktok.com/")
            return len(parts) > 1 and len(parts[1].strip()) > 0
        return False

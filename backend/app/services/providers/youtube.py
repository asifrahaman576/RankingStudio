from app.services.providers.base import BaseProvider

class YouTubeShortsProvider(BaseProvider):
    @property
    def platform_name(self) -> str:
        return "YouTube Shorts"

    def matches(self, url: str) -> bool:
        url_lower = url.lower()
        return "youtube.com/shorts/" in url_lower or "youtu.be/" in url_lower or "youtube.com/watch" in url_lower

    def validate(self, url: str) -> bool:
        url_lower = url.lower()
        if "youtube.com/shorts/" in url_lower:
            parts = url.split("shorts/")
            return len(parts) > 1 and len(parts[1].split("?")[0].strip()) > 0
        elif "youtu.be/" in url_lower:
            parts = url.split("youtu.be/")
            return len(parts) > 1 and len(parts[1].split("?")[0].strip()) > 0
        elif "youtube.com/watch" in url_lower:
            return "v=" in url_lower
        return False

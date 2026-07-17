from app.services.providers.base import BaseProvider

class InstagramProvider(BaseProvider):
    @property
    def platform_name(self) -> str:
        return "Instagram"

    def matches(self, url: str) -> bool:
        url_lower = url.lower()
        return "instagram.com" in url_lower

    def validate(self, url: str) -> bool:
        # Placeholder adapter: Instagram is not supported in Milestone 2
        return False

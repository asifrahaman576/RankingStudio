from typing import Optional
from app.services.providers import providers_list
from app.services.providers.base import BaseProvider
from app.utils.logger import logger

class ProviderService:
    def get_provider(self, url: str) -> Optional[BaseProvider]:
        for provider in providers_list:
            if provider.matches(url):
                return provider
        return None

    def validate_url(self, url: str) -> bool:
        provider = self.get_provider(url)
        if not provider:
            logger.warning(f"No provider matches URL: {url}")
            return False
        is_valid = provider.validate(url)
        if not is_valid:
            logger.warning(f"URL structure is invalid for provider {provider.platform_name}: {url}")
        return is_valid

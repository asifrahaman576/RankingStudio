from abc import ABC, abstractmethod

class BaseProvider(ABC):
    @abstractmethod
    def matches(self, url: str) -> bool:
        """Returns True if the URL is handled by this provider."""
        pass

    @abstractmethod
    def validate(self, url: str) -> bool:
        """Validates if the URL format is correct for this provider."""
        pass

    @property
    @abstractmethod
    def platform_name(self) -> str:
        """Name of the platform."""
        pass

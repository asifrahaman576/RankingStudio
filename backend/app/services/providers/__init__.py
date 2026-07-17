from app.services.providers.youtube import YouTubeShortsProvider
from app.services.providers.tiktok import TikTokProvider
from app.services.providers.instagram import InstagramProvider

# Active providers list
providers_list = [
    YouTubeShortsProvider(),
    TikTokProvider(),
    InstagramProvider()
]

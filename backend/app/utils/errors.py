import datetime

class RankingStudioError(Exception):
    """Base application exception for all structured errors in RankingStudio."""
    def __init__(self, error_code: str, user_message: str, technical_message: str):
        self.error_code = error_code
        self.user_message = user_message
        self.technical_message = technical_message
        self.timestamp = datetime.datetime.now(datetime.timezone.utc).isoformat()
        super().__init__(self.technical_message)

    def to_dict(self) -> dict:
        return {
            "errorCode": self.error_code,
            "userMessage": self.user_message,
            "technicalMessage": self.technical_message,
            "timestamp": self.timestamp
        }

class ProjectValidationError(RankingStudioError):
    def __init__(self, user_message: str, technical_message: str):
        super().__init__(
            error_code="PROJECT_VALIDATION_ERROR",
            user_message=user_message,
            technical_message=technical_message
        )

class FilterValidationError(RankingStudioError):
    def __init__(self, user_message: str, technical_message: str):
        super().__init__(
            error_code="FILTER_VALIDATION_ERROR",
            user_message=user_message,
            technical_message=technical_message
        )

class FFmpegExecutionError(RankingStudioError):
    def __init__(self, user_message: str, technical_message: str):
        super().__init__(
            error_code="FFMPEG_EXECUTION_ERROR",
            user_message=user_message,
            technical_message=technical_message
        )

class ExportError(RankingStudioError):
    def __init__(self, user_message: str, technical_message: str):
        super().__init__(
            error_code="EXPORT_ERROR",
            user_message=user_message,
            technical_message=technical_message
        )

class QueueError(RankingStudioError):
    def __init__(self, user_message: str, technical_message: str):
        super().__init__(
            error_code="QUEUE_ERROR",
            user_message=user_message,
            technical_message=technical_message
        )

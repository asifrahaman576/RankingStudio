from pathlib import Path
from typing import Optional, List
from app.constants.download import DEFAULT_YT_DLP_FORMAT

class YtDlpCommandBuilder:
    def __init__(self, ytdlp_path: str):
        self.ytdlp_path = ytdlp_path

    def build_command(
        self,
        url: str,
        output_path: Path,
        format_spec: str = DEFAULT_YT_DLP_FORMAT,
        cookies_file: Optional[Path] = None,
        headers: Optional[List[str]] = None,
        user_agent: Optional[str] = None,
        proxy: Optional[str] = None,
        rate_limit: Optional[str] = None,
        additional_args: Optional[List[str]] = None
    ) -> List[str]:
        cmd = [
            self.ytdlp_path,
            "-f", format_spec,
            "--merge-output-format", "mp4",
            "--no-playlist",
            "-o", output_path.as_posix()
        ]

        if cookies_file:
            cmd.extend(["--cookies", cookies_file.as_posix()])

        if user_agent:
            cmd.extend(["--user-agent", user_agent])

        if proxy:
            cmd.extend(["--proxy", proxy])

        if rate_limit:
            cmd.extend(["-r", rate_limit])

        if headers:
            for h in headers:
                cmd.extend(["--add-header", h])

        if additional_args:
            cmd.extend(additional_args)

        # Always place URL at the end of the command array
        cmd.append(url)
        return cmd

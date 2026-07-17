# RankingStudio Architecture Documentation

This document describes the design, components, and pipeline architecture of the portrait video rendering engine inside **RankingStudio**.

---

## 1. Modular Rendering Engine Pipeline

The rendering engine decomposes video processing into single-responsibility pipeline services:

```mermaid
graph TD
    ProjectState[ProjectState JSON] --> |1. Validate| ProjectValidator[ProjectValidator]
    ProjectValidator --> |2. Prepare Overlays| OverlayPipeline[OverlayPipeline]
    OverlayPipeline --> |PNG Overlays Cache| OverlayService[OverlayService]
    OverlayPipeline --> |3. Resolve Audio| AudioPipeline[AudioPipeline]
    AudioPipeline --> |AudioConfiguration| RenderCompiler[RenderCompiler]
    RenderCompiler --> |4. Compile Graph| FFmpegBuilder[FFmpegBuilder]
    FFmpegBuilder --> |Graph Composition| FilterGraph[FilterGraph Model]
    FFmpegBuilder --> |RenderPlan| FFmpegExecutor[FFmpegExecutor]
    FFmpegExecutor --> |5. Finalize & Clean| ExportPipeline[ExportPipeline]
    ExportPipeline --> |Clean Temp Files| ExportService[ExportService]
```

### Component Breakdown

| Module | Location | Responsibility |
|---|---|---|
| **`ProjectValidator`** | `backend/app/services/project_validator.py` | Validates composition slots schema, file paths existence, and slot counts. |
| **`OverlayPipeline`** | `backend/app/services/overlay_pipeline.py` | Coordinates programmatically rendering title overlays, rank badge graphics, and subtitles. |
| **`AudioPipeline`** | `backend/app/services/audio_pipeline.py` | Resolves background music file, volumes, and flags into an `AudioConfiguration`. |
| **`RenderCompiler`** | `backend/app/services/render_compiler.py` | Pure compiler producing an immutable, structurally verified `RenderPlan`. |
| **`FFmpegExecutor`** | `backend/app/services/ffmpeg_executor.py` | Spawns `ffmpeg` subprocesses, tracks timecode logs, and handles cancellation. |
| **`ExportPipeline`** | `backend/app/services/export_pipeline.py` | Manages final logs formatting, checksum calculation, and temporary resources cleanup. |

---

## 2. FFmpeg Filter Graph Builder

The complex FFmpeg command is compiled through modular sub-builders:

*   **`VideoGraphBuilder`**: Handles cropping (center/blur/manual), scaling to `1080x1920` portrait mode, and normalising frame rates.
*   **`AudioGraphBuilder`**: normalizes audio streams, trim endpoints, and resamples to `44100Hz` stereo.
*   **`OverlayGraphBuilder`**: Layer-stacks PNG headers, SVGs badges, and subtitles.
*   **`ConcatGraphBuilder`**: Concatenates clip video and audio segments.

These construct a structured **`FilterGraph`** model serialized to generate the final CLI execution arguments array.

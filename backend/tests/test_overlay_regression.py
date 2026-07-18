import os
import sys
import shutil
import json
from pathlib import Path

# Setup pathing
sys.path.insert(0, str(Path(__file__).parent.parent))
os.chdir(str(Path(__file__).parent.parent))

from database.db import SessionLocal
from models.models import RenderJob, ProjectMetadata
from app.services.render_service import RenderService
from app.utils.config import settings

def test_overlay_regression():
    print("======================================================================")
    print("STARTING REGRESSION TEST: Overlay Cache Self-Healing & Export")
    print("======================================================================")

    # 1. Clean up and delete overlay cache directory completely
    cache_dir = settings.project_root / "runtime" / "cache" / "overlays"
    if cache_dir.exists():
        print(f"Deleting overlay cache directory: {cache_dir.as_posix()}...")
        shutil.rmtree(cache_dir)
    
    assert not cache_dir.exists(), "Failed to delete overlay cache directory!"
    print("[OK] Confirmed overlay cache directory is deleted.")

    # 2. Locate the most recent project with assets to trigger a render
    projects_dir = settings.project_root / "runtime" / "projects"
    folders = sorted(projects_dir.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True)
    project_uuid = None
    project_name = None
    for proj_dir in folders:
        f = proj_dir / 'project.json'
        if not f.exists():
            continue
        try:
            data = json.loads(f.read_text(encoding='utf-8'))
            content = data.get('content', data)
            slots = content.get('slots', [])
            if any(s.get('assetId') for s in slots):
                project_uuid = data.get('uuid')
                project_name = data.get('name', 'Test Project')
                print(f"Using project: {project_name} (UUID: {project_uuid})")
                break
        except Exception:
            continue

    if not project_uuid:
        print("[FAIL] No project with active assets found to test rendering!")
        sys.exit(1)

    # 3. Initialize render service
    db = SessionLocal()
    try:
        from app.services.overlay_service import OverlayService
        from app.services.audio_service import AudioService
        from app.services.export_service import ExportService
        from app.services.ffmpeg_builder import FFmpegBuilder
        from app.services.ffmpeg_executor import FFmpegExecutor

        overlay_service = OverlayService()
        audio_service = AudioService()
        export_service = ExportService()
        ffmpeg_builder = FFmpegBuilder(settings.ffmpeg_path)
        ffmpeg_executor = FFmpegExecutor(settings.ffmpeg_path)

        render_service = RenderService(
            overlay_service=overlay_service,
            audio_service=audio_service,
            export_service=export_service,
            ffmpeg_builder=ffmpeg_builder,
            executor=ffmpeg_executor
        )

        # Reset narration status to prevent blockage in regression test
        project_meta = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
        if project_meta and project_meta.folder:
            f_paths = [
                projects_dir / project_meta.folder / "project.json",
                projects_dir / folders[0].name / "project.json"
            ]
            for f_path in f_paths:
                if f_path.exists():
                    try:
                        with open(f_path, "r", encoding="utf-8") as f_in:
                            proj_d = json.load(f_in)
                        c_d = proj_d.get("content", proj_d) if isinstance(proj_d.get("content"), dict) else proj_d
                        for slot in c_d.get("slots", []):
                            if slot.get("narrationStatus") in ["Generating", "Generation Failed"]:
                                slot["narrationStatus"] = "Not Generated"
                        with open(f_path, "w", encoding="utf-8") as f_out:
                            json.dump(proj_d, f_out, indent=2)
                    except Exception as e:
                        print(f"Failed to reset narration status for {f_path}: {e}")

        # 4. Trigger production render job
        print("Submitting render job...")
        job_id = render_service.submit_render_job(db, project_uuid)
        print(f"Job enqueued: {job_id}")

        # Execute render job synchronously
        print("Executing render job synchronously...")
        render_service.execute_render_job(db, job_id)

        # 5. Verify results
        job = db.query(RenderJob).filter(RenderJob.id == job_id).first()
        assert job is not None, "Render job not found in DB after execution!"
        print(f"Final status in database: {job.status}")
        print(f"Final job message: {job.message}")

        if job.status != "COMPLETED":
            print(f"[FAIL] Render job did not complete successfully. Status: {job.status}")
            sys.exit(1)

        # 6. Verify overlay directory was recreated
        assert cache_dir.exists(), "[FAIL] Overlay cache directory was not recreated!"
        print("[OK] Confirmed overlay cache directory was successfully recreated.")

        # 7. Verify expected overlay files exist
        cache_files = list(cache_dir.glob("*.png"))
        print(f"Files found in recreated cache directory: {[f.name for f in cache_files]}")
        
        has_ranking = any("ranking_" in f.name for f in cache_files)
        has_badge = any("badge_" in f.name for f in cache_files)
        has_header = any("header_" in f.name for f in cache_files)

        assert has_ranking, "[FAIL] No ranking list overlays found in cache!"
        assert has_badge, "[FAIL] No badge overlays found in cache!"
        assert has_header, "[FAIL] No header overlays found in cache!"
        print("[OK] Confirmed all expected overlay images are present in cache.")

        # 8. Verify video file was successfully written
        output_file = settings.project_root / "runtime" / "exports" / job.output_path
        assert output_file.exists(), f"[FAIL] Output video file not found at: {output_file.as_posix()}"
        print(f"[OK] Confirmed output video is exported to: {output_file.as_posix()}")

        # 9. Extract a frame and check size
        temp_frame = settings.project_root / "runtime" / "temp" / "regression_test_frame.png"
        if temp_frame.exists():
            temp_frame.unlink()

        import subprocess
        ffmpeg_cmd = [
            Path(settings.ffmpeg_path).as_posix(), "-y", "-ss", "1.0", "-i", output_file.as_posix(),
            "-frames:v", "1", "-update", "1", temp_frame.as_posix()
        ]
        res = subprocess.run(ffmpeg_cmd, capture_output=True, text=True)
        assert res.returncode == 0, f"[FAIL] FFmpeg failed to extract verification frame: {res.stderr}"
        assert temp_frame.exists(), "[FAIL] Verification frame was not created!"
        
        from PIL import Image
        img = Image.open(temp_frame)
        print(f"[OK] Extracted verification frame size: {img.size[0]}x{img.size[1]}")
        assert img.size == (1080, 1920), f"[FAIL] Unexpected resolution: {img.size}"

        print("\n======================================================================")
        print("REGRESSION TEST PASSED SUCCESSFULLY!")
        print("======================================================================")

    finally:
        db.close()

if __name__ == "__main__":
    test_overlay_regression()

import os
import sys
import shutil
import json
from pathlib import Path
from unittest.mock import MagicMock, patch

# Setup pathing
sys.path.insert(0, str(Path(__file__).parent.parent))
os.chdir(str(Path(__file__).parent.parent))

from database.db import SessionLocal
from models.models import ProjectMetadata, RenderJob
from app.utils.config import settings
from app.utils.errors import ProjectValidationError
from app.services.ai import AzureSpeechService, AzureSpeechError, SubtitleService, AIAssetService
from app.services.project_service import ProjectService
from app.services.render_service import RenderService
from app.services.ffmpeg_builder import FFmpegBuilder
import azure.cognitiveservices.speech as speechsdk

def test_azure_offline_and_auth_handling():
    print("Testing offline and credential validation handling...")
    
    # Missing credentials should raise Authentication Failure
    service = AzureSpeechService(subscription_key="", region="")
    try:
        service.text_to_speech("hello", Path("dummy.wav"))
        assert False, "Should have raised authentication error due to missing keys."
    except AzureSpeechError as e:
        assert e.state == "Authentication Failure"
        print("[OK] Confirmed missing keys trigger auth error.")
        
    try:
        service.speech_to_text(Path("dummy.wav"))
        assert False, "Should have raised authentication error due to missing keys."
    except AzureSpeechError as e:
        assert e.state == "Authentication Failure"
        print("[OK] Confirmed missing keys trigger auth error (STT).")


@patch("azure.cognitiveservices.speech.SpeechSynthesizer")
def test_azure_speech_synthesis_states(mock_synth_class):
    print("Testing Azure speech synthesis mock error mapping...")
    
    # Mock authentication cancellation
    mock_result = MagicMock()
    mock_result.reason = speechsdk.ResultReason.Canceled
    
    mock_cancel_details = MagicMock()
    mock_cancel_details.reason = speechsdk.CancellationReason.Error
    mock_cancel_details.error_code = speechsdk.CancellationErrorCode.AuthenticationFailure
    mock_cancel_details.error_details = "Invalid API key"
    
    with patch("azure.cognitiveservices.speech.CancellationDetails", return_value=mock_cancel_details):
        mock_synth = MagicMock()
        mock_synth.speak_text_async.return_value.get.return_value = mock_result
        mock_synth_class.return_value = mock_synth
        
        service = AzureSpeechService(subscription_key="dummy_key", region="dummy_region")
        try:
            service.text_to_speech("hello", Path("dummy.wav"))
            assert False, "Should raise AzureSpeechError"
        except AzureSpeechError as e:
            assert e.state == "Invalid subscription key"
            print("[OK] Correctly mapped CancellationErrorCode.AuthenticationFailure.")

    # Mock connection failure (offline)
    mock_cancel_details.error_code = speechsdk.CancellationErrorCode.ConnectionFailure
    mock_cancel_details.error_details = "Cannot resolve DNS"
    with patch("azure.cognitiveservices.speech.CancellationDetails", return_value=mock_cancel_details):
        try:
            service.text_to_speech("hello", Path("dummy.wav"))
            assert False, "Should raise AzureSpeechError"
        except AzureSpeechError as e:
            assert e.state == "Network connection failed"
            print("[OK] Correctly mapped CancellationErrorCode.ConnectionFailure (offline).")


def test_subtitle_service_grouping_and_editing():
    print("Testing subtitle grouping, saving and inline editing...")
    sub_service = SubtitleService()
    
    # Check grouping logic
    words = [
        {"word": "Hello", "startTime": 0.0, "endTime": 0.4},
        {"word": "world", "startTime": 0.5, "endTime": 0.9},
        {"word": "this", "startTime": 1.0, "endTime": 1.4},
        {"word": "is", "startTime": 1.5, "endTime": 1.9},
        {"word": "a", "startTime": 2.0, "endTime": 2.4},
        {"word": "test", "startTime": 2.5, "endTime": 2.9}
    ]
    
    segments = sub_service.group_words_to_segments(words)
    # With max words=5, it should split into 2 segments: [Hello world this is a] and [test]
    assert len(segments) == 2
    assert segments[0]["text"] == "Hello world this is a"
    assert segments[1]["text"] == "test"
    assert segments[0]["start"] == 0.0
    assert segments[0]["end"] == 2.4
    print("[OK] Subtitle grouping logic behaves correctly.")

    # Check saving and editing
    temp_json = Path("runtime/temp/test_subtitles.json")
    temp_json.parent.mkdir(parents=True, exist_ok=True)
    if temp_json.exists():
        temp_json.unlink()
        
    sub_service.save_subtitles(temp_json, segments)
    assert temp_json.exists()
    
    # Edit second segment
    success = sub_service.update_segment_text(temp_json, 1, "test edited")
    assert success
    
    loaded = sub_service.load_subtitles(temp_json)
    assert loaded[1]["text"] == "test edited"
    print("[OK] Subtitle saving, loading, and editing are persisted correctly.")
    temp_json.unlink()


def test_ai_asset_service_lifecycle():
    print("Testing AI Asset Service file operations...")
    asset_service = AIAssetService()
    
    project_folder = "test_project_lifecycle"
    slot_id = "slot-1"
    
    slot_dir = asset_service.get_slot_assets_dir(project_folder, slot_id)
    slot_dir.mkdir(parents=True, exist_ok=True)
    
    voice_file = slot_dir / "voice.wav"
    sub_file = slot_dir / "ai_subtitles.json"
    
    voice_file.write_text("dummy wave")
    sub_file.write_text("dummy subtitles")
    
    assert voice_file.exists()
    assert sub_file.exists()
    
    # Test duplication
    dest_slot = "slot-2"
    asset_service.duplicate_slot(project_folder, slot_id, dest_slot)
    
    dest_dir = asset_service.get_slot_assets_dir(project_folder, dest_slot)
    assert (dest_dir / "voice.wav").exists()
    assert (dest_dir / "ai_subtitles.json").exists()
    print("[OK] Slot generated assets duplication behaves correctly.")
    
    # Test reset slot
    asset_service.reset_slot(project_folder, slot_id)
    assert not slot_dir.exists()
    print("[OK] Slot reset cleans up directories correctly.")
    
    # Test project cleanup
    asset_service.cleanup_project(project_folder)
    assert not asset_service.get_generated_dir(project_folder).exists()
    print("[OK] Project generated assets cleanup deletes the generated folder.")


def test_project_service_slot_replacement_reset():
    print("Testing slot replacement cleanup via ProjectService...")
    db = SessionLocal()
    proj_service = ProjectService()
    
    project_uuid = "test_cleanup_proj"
    project_folder = "test_cleanup_folder"
    
    # Setup test project database record
    proj = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
    if not proj:
        proj = ProjectMetadata(uuid=project_uuid, folder=project_folder, name="Test Project")
        db.add(proj)
        db.commit()

    # Pre-populate slot-1 with generated assets
    slot_dir = settings.projects_dir / project_folder / "generated" / "slot-1"
    slot_dir.mkdir(parents=True, exist_ok=True)
    (slot_dir / "voice.wav").write_text("dummy voice")
    
    assert (slot_dir / "voice.wav").exists()

    # 1. Save project with assetId unchanged
    data1 = {
        "uuid": project_uuid,
        "folder": project_folder,
        "slots": [
            {"id": "slot-1", "assetId": "asset-abc", "narrationText": "hello"}
        ]
    }
    proj_service.save_project(db, project_uuid, data1)
    # Directory should still exist
    assert (slot_dir / "voice.wav").exists()

    # 2. Save project with assetId changed (replaced/cleared)
    data2 = {
        "uuid": project_uuid,
        "folder": project_folder,
        "slots": [
            {"id": "slot-1", "assetId": "asset-xyz", "narrationText": "hello"}
        ]
    }
    proj_service.save_project(db, project_uuid, data2)
    # Directory should have been automatically cleaned up!
    assert not slot_dir.exists()
    print("[OK] ProjectService correctly resets generated assets when a slot's assetId changes.")
    
    # Clean up project
    shutil.rmtree(settings.projects_dir / project_folder, ignore_errors=True)
    db.delete(proj)
    db.commit()
    db.close()


def test_export_blocked_while_generating_or_failed():
    print("Testing that export is blocked when generating or generation failed...")
    db = SessionLocal()
    
    # Setup mock dependencies for RenderService
    mock_overlay = MagicMock()
    mock_audio = MagicMock()
    mock_export = MagicMock()
    mock_ffmpeg_builder = MagicMock()
    mock_ffmpeg_builder.ffmpeg_path = settings.ffmpeg_path
    mock_executor = MagicMock()
    
    render_service = RenderService(
        overlay_service=mock_overlay,
        audio_service=mock_audio,
        export_service=mock_export,
        ffmpeg_builder=mock_ffmpeg_builder,
        executor=mock_executor
    )
    
    project_uuid = "test_render_block_proj"
    project_folder = "test_render_block_folder"
    
    proj = db.query(ProjectMetadata).filter(ProjectMetadata.uuid == project_uuid).first()
    if not proj:
        proj = ProjectMetadata(uuid=project_uuid, folder=project_folder, name="Test Project")
        db.add(proj)
        db.commit()

    proj_dir = settings.projects_dir / project_folder
    proj_dir.mkdir(parents=True, exist_ok=True)
    project_file = proj_dir / "project.json"

    # Write a project with a slot currently "Generating"
    proj_data = {
        "uuid": project_uuid,
        "folder": project_folder,
        "slots": [
            {"id": "slot-1", "assetId": "asset-1", "narrationStatus": "Generating"}
        ]
    }
    with open(project_file, "w", encoding="utf-8") as f:
        json.dump(proj_data, f)
        
    try:
        render_service.submit_render_job(db, project_uuid)
        assert False, "Should have blocked job submission since narrationStatus is 'Generating'"
    except ProjectValidationError as e:
        assert "active or has failed" in e.user_message
        print("[OK] Confirmed export is blocked when status is 'Generating'.")

    # Write a project with a slot currently "Generation Failed"
    proj_data["slots"][0]["narrationStatus"] = "Generation Failed"
    with open(project_file, "w", encoding="utf-8") as f:
        json.dump(proj_data, f)
        
    try:
        render_service.submit_render_job(db, project_uuid)
        assert False, "Should have blocked job submission since narrationStatus is 'Generation Failed'"
    except ProjectValidationError as e:
        assert "active or has failed" in e.user_message
        print("[OK] Confirmed export is blocked when status is 'Generation Failed'.")

    # Clean up project
    shutil.rmtree(proj_dir, ignore_errors=True)
    db.delete(proj)
    db.commit()
    db.close()


def test_backwards_compatibility():
    print("Testing backwards compatibility with existing projects without AI fields...")
    
    # Create project state lacking AI fields
    project_state = {
        "uuid": "test_backwards",
        "slots": [
            {"id": "slot-1", "assetId": "video1", "volume": 0.8}
        ]
    }
    
    clips_overlays = [
        {
            "id": "slot-1",
            "localPath": "dummy.mp4",
            "trim": {"startTime": 0.0, "endTime": 6.0},
            "hasAudio": True,
            "badge_overlay_path": "badge.png",
            "header_overlay_path": "header.png",
            "subtitle_overlay_path": "sub.png"
        }
    ]
    
    builder = FFmpegBuilder(settings.ffmpeg_path)
    
    # We execute compilation. It should succeed without any errors.
    plan = builder.build_render_plan(
        project_state=project_state,
        clips_overlays=clips_overlays,
        bg_music_path=None,
        music_volume=0.5,
        output_mp4=Path("output.mp4")
    )
    
    assert plan is not None
    # Confirm that original video volume defaults properly
    assert "volume=0.8" in plan.filter_graph
    print("[OK] Backwards compatibility verified. Projects load, compile, and mix seamlessly.")


if __name__ == "__main__":
    test_azure_offline_and_auth_handling()
    test_azure_speech_synthesis_states()
    test_subtitle_service_grouping_and_editing()
    test_ai_asset_service_lifecycle()
    test_project_service_slot_replacement_reset()
    test_export_blocked_while_generating_or_failed()
    test_backwards_compatibility()
    print("======================================================================")
    print("ALL AI NARRATION & SUBTITLE FEATURE TESTS PASSED SUCCESSFULLY!")
    print("======================================================================")

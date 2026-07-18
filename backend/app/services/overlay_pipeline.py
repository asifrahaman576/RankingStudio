from typing import List, Tuple
from sqlalchemy.orm import Session

from app.utils.logger import logger
from app.services.overlay_service import OverlayService
from models.models import AssetCache


class OverlayPipeline:
    """Prepares overlay PNG images for all clip slots in a render job."""

    def __init__(self, overlay_service: OverlayService):
        self.overlay_service = overlay_service

    # ════════════════════════════════════════════════════════════════════
    # FIXED: prepare - now uses reverse order for rendering
    # ════════════════════════════════════════════════════════════════════
    def prepare(
        self,
        db: Session,
        project_state: dict,
        active_slots: list
    ) -> Tuple[List[dict], List[str], List[bool]]:
        """Generate overlay PNGs for all active clip slots in reverse order."""
        clips_overlays = []
        source_hashes = []
        clip_has_audio = []

        header_data = project_state.get("header", {})
        subtitle_defaults = project_state.get("subtitleDefaults", {})
        rank_appearance = project_state.get("rankAppearance", {})
        ranking_list = project_state.get("rankingList", {})
        
        # ════════════════════════════════════════════════════════════════════
        # REVERSE ORDER: slot-5 FIRST for rendering
        # ════════════════════════════════════════════════════════════════════
        playback_order = ['slot-5', 'slot-4', 'slot-3', 'slot-2', 'slot-1']
        logger.info(f"OverlayPipeline: Using reverse order for overlays: {playback_order}")
        
        slots = project_state.get("slots", [])
        slots_map = {s.get("id"): s for s in slots if s.get("id")}
        
        # Get all slots that have assets, in reverse order
        ordered_slots = []
        for slot_id in playback_order:
            slot = slots_map.get(slot_id)
            if slot and slot.get("assetId") and slot.get("localPath"):
                ordered_slots.append(slot)
                logger.info(f"OverlayPipeline: Slot {slot_id} has asset, adding to render queue")

        # If no slots in playback_order have assets, fallback
        if not ordered_slots:
            ordered_slots = active_slots
            logger.warning("OverlayPipeline: No slots in playback_order have assets, using active_slots")

        for idx, slot in enumerate(ordered_slots):
            slot_id = slot.get("id", "")
            rank = int(slot_id.split("-")[1]) if "-" in slot_id else (idx + 1)
            logger.info(f"OverlayPipeline: Processing slot {slot_id} (Rank #{rank})")

            # Generate ranking list overlay for this specific slot segment
            ranking_list_overlay_path = self.overlay_service.generate_ranking_list_overlay(
                ranking_list=ranking_list,
                slots=slots,
                active_slot_id=slot_id,
                rank_appearance=rank_appearance,
                playback_order=playback_order
            )

            # Lookup asset cache record to determine audio availability
            asset_cache = db.query(AssetCache).filter(AssetCache.id == slot["assetId"]).first()
            has_audio = True
            if asset_cache:
                source_hashes.append(asset_cache.hash)
                if not asset_cache.audio_codec or asset_cache.audio_codec.lower() in ["", "none", "null"]:
                    has_audio = False
                    logger.info(f"OverlayPipeline: Slot {slot_id} has no audio track")
            clip_has_audio.append(has_audio)

            # Generate (or retrieve from SHA-256 cache) overlay PNGs
            header_overlay_path = self.overlay_service.generate_header_overlay(
                header_data=header_data
            )
            badge_overlay_path = self.overlay_service.generate_badge_overlay(
                badge_relative_path=slot.get("rankBadge", f"default/{rank}.svg"),
                rank=rank,
                rank_appearance=rank_appearance
            )
            subtitle_overlay_path = self.overlay_service.generate_subtitle_overlay(
                text=slot.get("subtitle", ""),
                subtitle_defaults=subtitle_defaults,
                rank_index=rank - 1
            )

            clips_overlays.append({
                "id": slot_id,
                "localPath": slot["localPath"],
                "trim": slot["trim"],
                "crop": slot.get("crop", {"mode": "center", "xOffset": 0, "yOffset": 0, "zoom": 1.0}),
                "hasAudio": has_audio,
                "header_overlay_path": header_overlay_path,
                "badge_overlay_path": badge_overlay_path,
                "subtitle_overlay_path": subtitle_overlay_path,
                "ranking_list_overlay_path": ranking_list_overlay_path,
            })

            logger.debug(f"OverlayPipeline: Prepared overlays for slot {rank}/{len(ordered_slots)}")

        logger.info(f"OverlayPipeline: Completed overlay preparation for {len(ordered_slots)} slots.")
        return clips_overlays, source_hashes, clip_has_audio
    # ════════════════════════════════════════════════════════════════════
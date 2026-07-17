from PIL import ImageDraw, ImageFont
from app.templates.base import BaseTemplate
from app.templates.utils import draw_text_with_outline_and_shadow, is_subtitle_visible

# ─── Classic Template ─────────────────────────────────────────────────────────
# Canvas: 1080 × 1920 px  |  Rank count: 5
# ─────────────────────────────────────────────────────────────────────────────

HEADER_HEIGHT        = 160
HEADER_LINE1_Y       = 108
HEADER_LINE2_Y       = 210
HEADER_FONT_SIZE     = 96

RANK_START_X         = 30
RANK_START_Y         = 454
RANK_SPACING         = 163
RANK_COUNT           = 5

NUMBER_FONT_SIZE     = 120
NUMBER_OUTLINE       = 6

NUMBER_COLOR_RANK3   = "#FF8C00"
NUMBER_COLOR_DEFAULT = "#FFFFFF"

SUBTITLE_OFFSET_X    = 160
SUBTITLE_FONT_SIZE   = 48
SUBTITLE_OUTLINE     = 3


class ClassicTemplate(BaseTemplate):
    def get_id(self) -> str:
        return "CLASSIC"

    def get_font_name(self) -> str:
        return "Anton"

    def render(self, draw: ImageDraw.Draw, overlay_type: str, payload: dict, font_path: str) -> None:
        if overlay_type == "header":
            self.draw_header(draw, payload, font_path)
        elif overlay_type == "ranking_list":
            self.draw_ranking(draw, payload.get("active_slots", []), payload, font_path)
        elif overlay_type == "badge":
            self.draw_badge(draw, payload, font_path)

    def draw_header(self, draw: ImageDraw.Draw, header_data: dict, font_path: str) -> None:
        title_line1      = (header_data.get("titleLine1") or "").upper() or "TOP 5"
        highlight_word   = (header_data.get("highlightWord") or "").upper()
        ending_word      = (header_data.get("endingWord") or "").upper()
        accent_color     = header_data.get("color", "#FFD700")
        highlight_words  = header_data.get("highlightWords", [])

        has_two_lines    = bool(highlight_word.strip() or ending_word.strip())
        bar_height       = (HEADER_LINE2_Y + 50) if has_two_lines else HEADER_HEIGHT

        draw.rectangle([(0, 0), (1080, bar_height)], fill=(0, 0, 0, 255))

        try:
            font = ImageFont.truetype(font_path, HEADER_FONT_SIZE)
        except Exception:
            font = ImageFont.load_default()

        if title_line1.strip():
            draw_text_with_outline_and_shadow(
                draw, (540, HEADER_LINE1_Y), title_line1, font,
                text_color="#FFFFFF", outline_color="#000000",
                outline_width=0, shadow_offset=3, anchor="ms"
            )

        if has_two_lines:
            line2 = f"{highlight_word} {ending_word}".strip()
            words = line2.split()
            space_w = draw.textlength(" ", font=font)
            word_lengths = [draw.textlength(w, font=font) for w in words]
            total_w = sum(word_lengths) + space_w * max(0, len(words) - 1)
            curr_x = 540 - total_w / 2

            hw_lookup = {hw.get("word", "").upper(): hw.get("color", accent_color)
                         for hw in highlight_words}

            for w, w_len in zip(words, word_lengths):
                clean_w = w.rstrip(".,!?").upper()
                color = hw_lookup.get(clean_w, "#FFFFFF")
                if clean_w == highlight_word:
                    color = "#00FF00"
                draw_text_with_outline_and_shadow(
                    draw, (int(curr_x + w_len / 2), HEADER_LINE2_Y), w, font,
                    text_color=color, outline_color="#000000",
                    outline_width=0, shadow_offset=3, anchor="ms"
                )
                curr_x += w_len + space_w

    def draw_badge(self, draw: ImageDraw.Draw, payload: dict, font_path: str) -> None:
        rank = payload.get("rank", 1)
        rank_appearance = payload.get("rank_appearance", {})
        
        idx = rank - 1
        if idx == 1:
            accent = "#FFFF00"
        elif idx == 2:
            accent = "#FF9000"
        else:
            accent = "#FFFFFF"

        try:
            font_num = ImageFont.truetype(font_path, NUMBER_FONT_SIZE)
        except Exception:
            font_num = ImageFont.load_default()

        center_y = RANK_START_Y + (rank - 1) * RANK_SPACING
        cx = RANK_START_X + NUMBER_FONT_SIZE / 2
        
        show_shape = rank_appearance.get("visible", True)
        label = f"{rank}" if show_shape else f"{rank}."
        
        self.draw_badge_shape_and_text(
            draw, cx, center_y, label, font_num,
            is_active=True, accent_color=accent, rank_appearance=rank_appearance,
            outline_width=NUMBER_OUTLINE, shadow_offset=4
        )

    # ════════════════════════════════════════════════════════════════════
    # FIXED: draw_ranking - fixed color logic and subtitle visibility
    # ════════════════════════════════════════════════════════════════════
    def draw_ranking(self, draw: ImageDraw.Draw, active_slots: list, payload: dict, font_path: str) -> None:
        """Draw all rank numbers and subtitles in a fixed 5-rank stack."""
        slots_map = {s.get("id"): s for s in active_slots if s.get("id")}
        active_id = payload.get("active_slot_id", "")
        rank_appearance = payload.get("rank_appearance", {})

        # Resolve subtitle font
        from app.utils.config import settings
        import os
        montserrat_bold = (settings.project_root / "assets" / "fonts" / "Montserrat-Bold.ttf").as_posix()
        font_sub_path = montserrat_bold if os.path.exists(montserrat_bold) else font_path

        try:
            font_num = ImageFont.truetype(font_path, NUMBER_FONT_SIZE)
            font_sub = ImageFont.truetype(font_sub_path, SUBTITLE_FONT_SIZE)
        except Exception:
            font_num = ImageFont.load_default()
            font_sub = ImageFont.load_default()

        playback_order = payload.get("playback_order")
        if not playback_order:
            playback_order = ["slot-5", "slot-4", "slot-3", "slot-2", "slot-1"]

        try:
            active_playback_idx = playback_order.index(active_id) if active_id else -1
        except ValueError:
            active_playback_idx = -1

        for idx in range(5):
            slot_id = f"slot-{idx + 1}"
            slot = slots_map.get(slot_id)
            
            subtitle_text = ""
            if slot:
                subtitle_text = slot.get("rankText", "") or slot.get("subtitle", "")
                
            is_active = (slot_id == active_id)

            # ════════════════════════════════════════════════════════════════
            # FIXED: Color logic - now uses idx (rank position) correctly
            # ════════════════════════════════════════════════════════════════
            if idx == 1:   # Rank #2
                num_color = "#FFFF00"
            elif idx == 2: # Rank #3
                num_color = "#FF9000"
            else:
                num_color = "#FFFFFF"
            # ════════════════════════════════════════════════════════════════

            center_y = RANK_START_Y + idx * RANK_SPACING
            cx = RANK_START_X + NUMBER_FONT_SIZE / 2

            show_shape = rank_appearance.get("visible", True)
            label = f"{idx + 1}" if show_shape else f"{idx + 1}."

            # 1. Draw badge
            self.draw_badge_shape_and_text(
                draw, cx, center_y, label, font_num,
                is_active=is_active, accent_color=num_color, rank_appearance=rank_appearance,
                outline_width=NUMBER_OUTLINE, shadow_offset=4
            )

            # 2. Draw subtitle using shared visibility helper
            is_visible = is_subtitle_visible(
                subtitle_text=subtitle_text,
                slot_id=slot_id,
                active_slot_id=active_id,
                playback_order=playback_order
            )
            
            if is_visible:
                sub_x = RANK_START_X + SUBTITLE_OFFSET_X
                draw_text_with_outline_and_shadow(
                    draw, (sub_x, center_y), subtitle_text, font_sub,
                    text_color="#FFFFFF", outline_color="#000000",
                    outline_width=6, shadow_offset=3, anchor="ls"
                )
    # ════════════════════════════════════════════════════════════════════
from PIL import ImageDraw

def draw_text_with_outline_and_shadow(draw: ImageDraw.Draw, position: tuple[int, int], text: str, font, text_color: str, outline_color: str, outline_width: int, shadow_offset: int, shadow_color: str = "#000000", anchor: str = "ms"):
    x, y = position
    # 1. Draw shadow first
    if shadow_offset > 0:
        sx, sy = x + shadow_offset, y + shadow_offset
        if outline_width > 0:
            for dx in range(-outline_width, outline_width + 1):
                for dy in range(-outline_width, outline_width + 1):
                    draw.text((sx + dx, sy + dy), text, font=font, fill=shadow_color, anchor=anchor)
        else:
            draw.text((sx, sy), text, font=font, fill=shadow_color, anchor=anchor)
            
    # 2. Draw outline (stroke)
    if outline_width > 0:
        for dx in range(-outline_width, outline_width + 1):
            for dy in range(-outline_width, outline_width + 1):
                draw.text((x + dx, y + dy), text, font=font, fill=outline_color, anchor=anchor)
                
    # 3. Draw main text
    draw.text((x, y), text, font=font, fill=text_color, anchor=anchor)


def is_subtitle_visible(
    subtitle_text: str,
    slot_id: str,
    active_slot_id: str,
    playback_order: list
) -> bool:
    """
    Determines if a subtitle should be rendered for the given slot
    under the cumulative reveal rule.
    """
    if not subtitle_text or not subtitle_text.strip():
        return False
    if not active_slot_id:
        # If no active slot is specified (static preview), show all subtitles
        return True
    
    try:
        active_idx = playback_order.index(active_slot_id)
    except ValueError:
        return True  # If active slot is not in playback_order, default to showing

    try:
        slot_idx = playback_order.index(slot_id)
    except ValueError:
        return False  # Current slot is not in playback_order, hide it

    return slot_idx <= active_idx


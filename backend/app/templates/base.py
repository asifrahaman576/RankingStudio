from abc import ABC, abstractmethod
from PIL import ImageDraw


class BaseTemplate(ABC):
    """
    Abstract base for all RankingStudio render templates.

    Required interface (all subclasses must implement):
        get_id()        — unique string key, e.g. "CLASSIC"
        get_font_name() — font family name used for drawing, e.g. "Anton"
        render()        — dispatcher: routes overlay_type to the correct draw method
        draw_header()   — renders the header bar onto the PIL frame
        draw_ranking()  — renders the full rank-number stack and subtitles

    Optional interface (legacy methods — subclasses may override, not required):
        draw_subtitle() — legacy; now rendered inline inside draw_ranking()
        draw_badge()    — legacy; badge circles removed in v2 canonical layout

    Architecture note:
        draw_badge() and draw_subtitle() are no longer abstract.
        The canonical v2 template renders numbers and subtitles together in
        draw_ranking(). These methods remain as no-ops on the base class for
        backwards compatibility with any external call sites.
    """

    @abstractmethod
    def get_id(self) -> str:
        pass

    @abstractmethod
    def get_font_name(self) -> str:
        pass

    @abstractmethod
    def render(self, draw: ImageDraw.Draw, overlay_type: str, payload: dict, font_path: str) -> None:
        """Route overlay_type to the appropriate draw method."""
        pass

    @abstractmethod
    def draw_header(self, draw: ImageDraw.Draw, header_data: dict, font_path: str) -> None:
        """Render the header bar (title + highlight word) onto the frame."""
        pass

    @abstractmethod
    def draw_ranking(self, draw: ImageDraw.Draw, active_slots: list, payload: dict, font_path: str) -> None:
        """Render the full rank-number stack with inline subtitles."""
        pass

    # ── Legacy no-op methods ──────────────────────────────────────────────────
    # These were abstract in the v1 architecture. In v2, badge circles are
    # removed and subtitles are rendered inline by draw_ranking(). They are
    # retained here as no-ops so that any external code calling them does not
    # raise AttributeError.

    def draw_subtitle(
        self,
        draw: ImageDraw.Draw,
        text: str,
        rank_index: int,
        ranking_list_visible: bool,
        subtitle_defaults: dict,
        font_path: str
    ) -> None:
        """Legacy method — subtitle is now rendered inline in draw_ranking()."""
        pass

    def draw_badge(
        self,
        draw: ImageDraw.Draw,
        rank: int,
        rank_appearance: dict,
        font_path: str
    ) -> None:
        """Draw active single badge overlay."""
        pass

    def draw_badge_shape_and_text(
        self,
        draw: ImageDraw.Draw,
        cx: float,
        cy: float,
        label: str,
        font,
        is_active: bool,
        accent_color: str,
        rank_appearance: dict,
        outline_width: int,
        shadow_offset: int
    ) -> None:
        from app.templates.utils import draw_text_with_outline_and_shadow
        import math

        show_shape = rank_appearance.get("visible", True)
        badge_style = rank_appearance.get("badgeStyle", "default")

        # Determine background fill and text color
        if is_active:
            bg_color = accent_color
            text_color = "#FFFFFF"
        else:
            bg_color = "#111827"
            text_color = "#FFFFFF"

        if show_shape:
            r = 45 # badge radius
            if badge_style == "minimal":
                # Outline circle
                outline_color = accent_color if is_active else "#FFFFFF"
                draw.ellipse([(cx - r, cy - r), (cx + r, cy + r)], fill=None, outline=outline_color, width=5)
                txt_color = accent_color if is_active else "#FFFFFF"
                draw_text_with_outline_and_shadow(
                    draw, (cx, cy), label, font,
                    text_color=txt_color, outline_color="#000000",
                    outline_width=outline_width, shadow_offset=shadow_offset, anchor="ms"
                )
            elif badge_style == "star":
                # Star shape
                points = []
                for i in range(10):
                    rad = r if i % 2 == 0 else r * 0.4
                    angle = i * math.pi / 5 - math.pi / 2
                    points.append((cx + rad * math.cos(angle), cy + rad * math.sin(angle)))
                draw.polygon(points, fill=bg_color, outline="#FFFFFF", width=3)
                draw_text_with_outline_and_shadow(
                    draw, (cx, cy), label, font,
                    text_color=text_color, outline_color="#000000",
                    outline_width=outline_width, shadow_offset=0, anchor="ms"
                )
            else:
                # Default filled circle
                draw.ellipse([(cx - r, cy - r), (cx + r, cy + r)], fill=bg_color, outline="#FFFFFF", width=3)
                draw_text_with_outline_and_shadow(
                    draw, (cx, cy), label, font,
                    text_color=text_color, outline_color="#000000",
                    outline_width=outline_width, shadow_offset=0, anchor="ms"
                )
        else:
            # Plain text only
            txt_color = accent_color if is_active else "#FFFFFF"
            draw_text_with_outline_and_shadow(
                draw, (cx, cy), label, font,
                text_color=txt_color, outline_color="#000000",
                outline_width=outline_width, shadow_offset=shadow_offset, anchor="ms"
            )

class RenderLayoutService:
    def get_draw_coordinates(self, element_type: str, x: float, y: float, w: float, h: float) -> tuple[float, float]:
        """
        Calculate top-left coordinate (draw_x, draw_y) for drawing on a 1080x1920 canvas based on standard origins:
        - Header: Top Center
        - Subtitle: Bottom Center
        - Badge/List: Top Left
        """
        if element_type == "header":
            draw_x = x - w / 2
            draw_y = y
        elif element_type == "subtitle":
            draw_x = x - w / 2
            draw_y = y - h
        else: # badge or rankingList
            draw_x = x
            draw_y = y
            
        return draw_x, draw_y

render_layout_service = RenderLayoutService()

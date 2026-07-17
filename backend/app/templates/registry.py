from app.templates.base import BaseTemplate
from app.templates.classic import ClassicTemplate

_REGISTRY: dict[str, BaseTemplate] = {
    "CLASSIC": ClassicTemplate()
}

def get_template(template_id: str) -> BaseTemplate:
    key = (template_id or "CLASSIC").upper()
    # Map legacy preset names to registry keys
    if key == "TEMPLATE1":
        key = "CLASSIC"
    elif key == "TEMPLATE2":
        key = "MODERN"
    elif key == "TEMPLATE3":
        key = "CARTOON"
        
    return _REGISTRY.get(key, _REGISTRY["CLASSIC"])

def register_template(template: BaseTemplate) -> None:
    _REGISTRY[template.get_id().upper()] = template

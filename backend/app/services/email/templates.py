"""Jinja2-based email template rendering with auto-escaping.

Every template has an HTML version; plain text is derived from a matching
``.txt`` companion file when present, otherwise generated from the HTML by
stripping tags (never used as the primary body for security mail).
"""

from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader, select_autoescape

_TEMPLATE_DIR = Path(__file__).resolve().parent / "templates"

_env = Environment(
    loader=FileSystemLoader(str(_TEMPLATE_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
    enable_async=True,
)


async def render_email(template_name: str, **context: Any) -> tuple[str, str]:
    """Return ``(html, text)`` for a template, both fully rendered."""
    html = await _env.get_template(f"{template_name}.html").render_async(**context)
    text_path = _TEMPLATE_DIR / f"{template_name}.txt"
    if text_path.exists():
        text = await _env.get_template(f"{template_name}.txt").render_async(**context)
    else:
        # Minimal tag strip — only for non-security templates.
        import re

        text = re.sub(r"<[^>]+>", "", html)
        text = re.sub(r"\n\s*\n+", "\n\n", text).strip()
    return html, text

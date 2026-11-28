"""Helpers for the password-reset flow.

The plaintext token is deliberately short-lived in memory: it is generated
here, embedded in the emailed link and submitted once by the browser. Only
the SHA-256 digest is ever persisted. Nothing in this module logs the token
or the generated URL.
"""

import hashlib
import secrets
from html import escape
from urllib.parse import quote

from app.core.config import settings


def generate_reset_token() -> str:
    """Return a cryptographically secure, URL-safe 256-bit token."""
    return secrets.token_urlsafe(32)


def hash_reset_token(token: str) -> str:
    """Digest used for storage and lookup; the plaintext is never stored."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def build_reset_url(token: str) -> str:
    """Build the trusted reset link.

    The token travels in the URL *fragment*: browsers never send fragments in
    HTTP requests or Referer headers, so the token does not reach server logs,
    proxies or third parties. The frontend removes it from the visible URL as
    soon as it has read it.
    """
    base = settings.password_reset_base_url
    locale = settings.password_reset_locale.strip().strip("/") or "en"
    return f"{base}/{locale}/reset-password#token={quote(token, safe='')}"


def reset_email_html(reset_url: str) -> str:
    """Spicikles-branded reset email. The URL is HTML-escaped before use."""
    safe_url = escape(reset_url, quote=True)
    return f"""<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
            <tr>
              <td style="padding-bottom:24px;font-size:22px;font-weight:700;color:#22C55E;">
                Spicikles
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:16px;font-size:22px;font-weight:700;line-height:1.3;">
                Reset your password
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:16px;font-size:15px;line-height:1.6;color:#444444;">
                We received a request to reset the password associated with your
                Spicikles account. Click the button below to choose a new password.
              </td>
            </tr>
            <tr>
              <td style="padding:8px 0 24px;">
                <a href="{safe_url}" style="display:inline-block;background:#22C55E;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;padding:14px 24px;border-radius:8px;">
                  Reset Password
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:8px;font-size:13px;line-height:1.6;color:#555555;">
                This link expires in 20 minutes and can only be used once.
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:24px;font-size:13px;line-height:1.6;color:#555555;">
                If you didn&apos;t request this change, you can safely ignore this
                email. Your existing password will remain unchanged.
              </td>
            </tr>
            <tr>
              <td style="border-top:1px solid #eeeeee;padding-top:16px;font-size:12px;color:#888888;">
                Spicikles &middot; Kerala Spice Market Platform
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
"""

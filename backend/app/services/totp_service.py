import hashlib
import secrets
import base64
from urllib.parse import quote

import pyotp


def generate_secret() -> str:
    return pyotp.random_base32()


def get_qr_uri(secret: str, email: str, issuer: str = "Spicikles") -> str:
    totp = pyotp.TOTP(secret)
    return totp.provisioning_uri(name=email, issuer_name=issuer)


def verify_code(secret: str, code: str) -> bool:
    totp = pyotp.TOTP(secret)
    return totp.verify(code, valid_window=1)


def generate_backup_codes(count: int = 8) -> list[str]:
    return [secrets.token_hex(4).upper() for _ in range(count)]


def hash_code(code: str) -> str:
    return hashlib.sha256(code.encode()).hexdigest()


def verify_backup_code(code: str, code_hash: str) -> bool:
    return hash_code(code.upper()) == code_hash

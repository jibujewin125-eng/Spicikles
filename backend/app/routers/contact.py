import logging

from fastapi import APIRouter
from pydantic import BaseModel, EmailStr
from typing import Optional

logger = logging.getLogger("spicikles.contact")

router = APIRouter(prefix="/contact", tags=["contact"])


class ContactMessage(BaseModel):
    name: str
    email: EmailStr
    subject: Optional[str] = ""
    message: str


@router.post("/send")
async def send_contact_message(body: ContactMessage):
    logger.info(f"Contact message from {body.name} ({body.email}): {body.subject}")
    # In production, send via email service (SendGrid, etc.)
    return {"status": "ok", "detail": "Message received. We'll get back to you soon."}

"""Administrative API package.

Assembles the administrative routers into a single ``router`` so that
``app.main`` continues to include it with one line, exactly as it did when this
was a single module.

Modules are grouped by the thing they administer rather than by HTTP verb, so a
change to how trader verification works touches one file.
"""

from fastapi import APIRouter

from app.routers.admin import (
    announcements,
    audit,
    communications,
    config,
    messages,
    moderation,
    overview,
    reports,
    search,
    staff,
    support,
    traders,
    users,
)

# The prefix lives here rather than on each sub-router so that the mount point of
# the whole console is defined in exactly one place.
router = APIRouter(prefix="/admin", tags=["admin"])

# Order matters only for route resolution where two routers could match the same
# path. The more specific prefixes are registered first so that, for example,
# ``/admin/traders/zones`` is matched by the traders router rather than being
# captured as a trader identifier by a later rule.
router.include_router(overview.router)
router.include_router(users.router)
router.include_router(traders.router)
router.include_router(staff.router)
router.include_router(audit.router)
router.include_router(messages.router)
router.include_router(reports.router)
router.include_router(support.router)
router.include_router(config.router)
router.include_router(moderation.router)
router.include_router(announcements.router)
router.include_router(communications.router)
router.include_router(search.router)

__all__ = ["router"]

"""Provision the first super administrator.

There is deliberately no HTTP endpoint, registration path or seed that can create
a privileged account. Administrative access is granted out of band, by an
operator with direct database access, which is the only provisioning route that
cannot be reached by an unauthenticated caller.

Usage, from the ``backend`` directory:

    # See what would happen, change nothing:
    python scripts/provision_admin.py --email you@example.com --dry-run

    # Grant super administrator:
    python scripts/provision_admin.py --email you@example.com

    # Grant a different administrative role:
    python scripts/provision_admin.py --email ops@example.com --role support_officer

The account must already exist and have an account type of ``admin``. If it does
not, this script says so rather than silently promoting a farmer or trader.
"""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import func, select  # noqa: E402

from app.core.database import async_session_factory  # noqa: E402
from app.core.permissions import ADMIN_ROLE_LABELS, ROLE_PERMISSIONS, SUPER_ADMIN  # noqa: E402
from app.models import AdminAssignment, User  # noqa: E402


async def _count_super_admins(session) -> int:
    return int(
        (
            await session.execute(
                select(func.count())
                .select_from(AdminAssignment)
                .where(AdminAssignment.admin_role == SUPER_ADMIN)
            )
        ).scalar()
        or 0
    )


async def provision(email: str, role: str, dry_run: bool, force: bool) -> int:
    if role not in ROLE_PERMISSIONS:
        print(f"error: '{role}' is not a recognised administrative role.")
        print("valid roles: " + ", ".join(sorted(ROLE_PERMISSIONS)))
        return 2

    async with async_session_factory() as session:
        user = (
            await session.execute(
                select(User).where(func.lower(User.email) == email.lower())
            )
        ).scalar_one_or_none()

        if user is None:
            print(f"error: no account found for {email}.")
            print("Register the account first, then run this script again.")
            return 1

        if user.role != "admin":
            print(
                f"error: {email} has account type '{user.role}', not 'admin'.\n"
                "An administrative role can only be granted to an administrator account.\n"
                "Change the account type first:\n"
                f"    UPDATE users SET role = 'admin' WHERE email = '{email}';"
            )
            return 1

        existing = (
            await session.execute(
                select(AdminAssignment).where(AdminAssignment.user_id == user.id)
            )
        ).scalar_one_or_none()

        existing_count = await _count_super_admins(session)

        if existing is not None and not force:
            print(
                f"error: {email} already holds '{existing.admin_role}'.\n"
                "Re-run with --force to change it."
            )
            return 1

        # Guard against an operator bootstrapping a second platform by accident
        # against a database that already has one.
        if existing is None and existing_count > 0 and not force:
            print(
                f"error: {existing_count} super administrator(s) already exist.\n"
                "This script is for initial provisioning. To grant access to another\n"
                "account, use the administration console (Staff & Permissions), which\n"
                "audits the change and cannot remove the last super administrator.\n"
                "Re-run with --force only if you intend to provision anyway."
            )
            return 1

        action = "change" if existing is not None else "grant"
        print(f"Account:  {user.email}")
        print(f"Name:     {user.name or '(not set)'}")
        print(f"Action:   {action} administrative role")
        print(f"Role:     {role} ({ADMIN_ROLE_LABELS[role]})")
        print(f"Permissions: {len(ROLE_PERMISSIONS[role])}")

        if dry_run:
            print("\n--dry-run: nothing was written.")
            return 0

        if existing is not None:
            existing.admin_role = role
            existing.note = "Provisioned by scripts/provision_admin.py"
        else:
            session.add(
                AdminAssignment(
                    user_id=user.id,
                    admin_role=role,
                    note="Provisioned by scripts/provision_admin.py",
                )
            )

        await session.commit()
        print("\nDone. The role takes effect on that account's next request.")
        return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Provision an administrative role for an existing admin account."
    )
    parser.add_argument(
        "--email", required=True, help="Email address of an existing admin account."
    )
    parser.add_argument(
        "--role",
        default=SUPER_ADMIN,
        help=f"Administrative role to grant (default: {SUPER_ADMIN}).",
    )
    parser.add_argument(
        "--dry-run", action="store_true", help="Show what would happen, change nothing."
    )
    parser.add_argument(
        "--force", action="store_true", help="Overwrite an existing assignment."
    )
    args = parser.parse_args()

    return asyncio.run(provision(args.email, args.role, args.dry_run, args.force))


if __name__ == "__main__":
    raise SystemExit(main())

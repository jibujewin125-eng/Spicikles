-- Migration 004: Remove phone numbers from users and traders
-- Removes users.phone and traders.contact_phone columns

ALTER TABLE users DROP COLUMN IF EXISTS phone;
ALTER TABLE traders DROP COLUMN IF EXISTS contact_phone;

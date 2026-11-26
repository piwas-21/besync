-- T-011: opt-in product analytics consent. Adds the ANALYTICS value to ConsentType.
-- Additive and data-safe: no existing row changes. Rollback: PostgreSQL cannot drop an enum value;
-- delete the ANALYTICS consent_records rows and leave the unused value in place.
ALTER TYPE "ConsentType" ADD VALUE 'ANALYTICS';

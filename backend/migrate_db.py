"""
migrate_db.py — Adds any missing columns to the `cases` table in Neon PostgreSQL.
Run once with: python migrate_db.py
"""
import asyncio
import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "")
# Convert to asyncpg URL, strip sslmode (asyncpg handles it differently)
ASYNC_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://").split("?")[0]

MIGRATIONS = [
    # Add columns that may be missing from older schema
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS verdict VARCHAR;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS confidence INTEGER;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS scan_id VARCHAR;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS scan_results TEXT;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS consent_given BOOLEAN;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS workflow_state TEXT;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS is_minor BOOLEAN DEFAULT FALSE;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS guest_id VARCHAR;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS description TEXT;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS file_hash VARCHAR;",
    # Add columns for image analysis results
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS archived_url TEXT;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS pdf_url TEXT;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS pdf_hash VARCHAR(255);",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS dmca_notice TEXT;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS complaint_letter TEXT;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS legal_sections INTEGER;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS severity VARCHAR(50);",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS audit_actions JSON;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS report_link TEXT;",
    "ALTER TABLE cases ADD COLUMN IF NOT EXISTS help_center TEXT;",
    # Create index on scan_id for fast lookup
    "CREATE INDEX IF NOT EXISTS ix_cases_scan_id ON cases (scan_id);",
    "CREATE INDEX IF NOT EXISTS ix_cases_guest_id ON cases (guest_id);",
    "CREATE INDEX IF NOT EXISTS ix_cases_file_hash ON cases (file_hash);",
    "CREATE INDEX IF NOT EXISTS ix_cases_archived_url ON cases(archived_url);",
    "CREATE INDEX IF NOT EXISTS ix_cases_pdf_url ON cases(pdf_url);",
]

async def run_migrations():
    from sqlalchemy.ext.asyncio import create_async_engine
    from sqlalchemy import text

    print(f"Connecting to database...")
    engine = create_async_engine(ASYNC_URL, echo=False)

    async with engine.begin() as conn:
        for sql in MIGRATIONS:
            try:
                await conn.execute(text(sql))
                print(f"  [OK]  {sql.split('IF NOT EXISTS')[-1].strip()[:60]}")
            except Exception as e:
                print(f"  [FAIL] {sql[:60]} -> {e}")

    await engine.dispose()
    print("\nMigration complete!")

if __name__ == "__main__":
    asyncio.run(run_migrations())

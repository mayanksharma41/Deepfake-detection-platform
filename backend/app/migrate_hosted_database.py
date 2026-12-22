"""Copy the hosted database once, without moving credentials or reports through logs."""

import hashlib
import logging

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncEngine

from app.db import Base, PrivateEvidenceReport, database_engine

logger = logging.getLogger(__name__)


async def report_digests(connection):
    table = PrivateEvidenceReport.__table__
    async with connection.stream(select(table.c.case_id, table.c.pdf)) as rows:
        return {case_id: hashlib.sha256(pdf).digest() async for case_id, pdf in rows}


async def migrate_hosted_database(source_url: str, target: AsyncEngine) -> None:
    source = database_engine(source_url)
    try:
        async with target.begin() as destination:
            await destination.execute(text(
                "CREATE TABLE IF NOT EXISTS deepguard_database_copy "
                "(completed boolean PRIMARY KEY CHECK (completed))"
            ))
            if await destination.scalar(text("SELECT completed FROM deepguard_database_copy")):
                return
            await destination.run_sync(Base.metadata.create_all)
            async with source.begin() as origin:
                await origin.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
                counts = {}
                for table in Base.metadata.sorted_tables:
                    if await destination.scalar(select(func.count()).select_from(table)):
                        raise RuntimeError("The migration destination must be empty.")
                    count = 0
                    async with origin.stream(select(table)) as rows:
                        async for batch in rows.mappings().partitions(32):
                            await destination.execute(table.insert(), [dict(row) for row in batch])
                            count += len(batch)
                    if count != await destination.scalar(select(func.count()).select_from(table)):
                        raise RuntimeError(f"Row count mismatch in {table.name}.")
                    counts[table.name] = count
                if await report_digests(origin) != await report_digests(destination):
                    raise RuntimeError("Private report integrity check failed.")
                await destination.execute(text("INSERT INTO deepguard_database_copy VALUES (true)"))
        logger.info("Hosted database copy verified: %s", counts)
    except Exception as exc:
        logger.error("Hosted database copy failed (%s). Original database remains intact.", type(exc).__name__)
        raise RuntimeError("Hosted database copy failed.") from None
    finally:
        await source.dispose()

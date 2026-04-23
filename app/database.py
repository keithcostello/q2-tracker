import os
import logging
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import DeclarativeBase

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite+aiosqlite:///./test.db")

# Railway provides postgres:// but SQLAlchemy needs postgresql+asyncpg://
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+asyncpg://", 1)
elif DATABASE_URL.startswith("postgresql://") and "+asyncpg" not in DATABASE_URL:
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

engine = create_async_engine(DATABASE_URL, echo=False)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with async_session() as session:
        yield session


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def migrate_db():
    """Add new columns to food_choices if they don't exist (PostgreSQL only).

    SQLite test environment uses create_all with the new schema directly,
    so no migration is needed there.
    """
    from sqlalchemy import text
    dialect = engine.dialect.name
    if dialect != "postgresql":
        return  # SQLite test env uses create_all, no migration needed

    async with engine.begin() as conn:
        migrations = [
            "ALTER TABLE food_choices ADD COLUMN IF NOT EXISTS meal_type VARCHAR(20)",
            "ALTER TABLE food_choices ADD COLUMN IF NOT EXISTS meal_option VARCHAR(50)",
            "ALTER TABLE food_choices ADD COLUMN IF NOT EXISTS sub_choices JSON",
            "ALTER TABLE food_choices ADD COLUMN IF NOT EXISTS custom_label VARCHAR(200)",
            "ALTER TABLE food_choices ADD COLUMN IF NOT EXISTS calories INTEGER",
            "ALTER TABLE food_choices ADD COLUMN IF NOT EXISTS logged_at TIMESTAMP",
            # Drop old columns if they exist
            "ALTER TABLE food_choices DROP COLUMN IF EXISTS choice_type",
            "ALTER TABLE food_choices DROP COLUMN IF EXISTS selected",
            "ALTER TABLE food_choices DROP COLUMN IF EXISTS options",
            # Backfill meal_type for any existing rows
            "UPDATE food_choices SET meal_type = 'breakfast' WHERE meal_type IS NULL",
            # Make meal_type NOT NULL after backfill
            "ALTER TABLE food_choices ALTER COLUMN meal_type SET NOT NULL",
            # Backfill logged_at
            "UPDATE food_choices SET logged_at = NOW() WHERE logged_at IS NULL",
            "ALTER TABLE food_choices ALTER COLUMN logged_at SET NOT NULL",
        ]
        for stmt in migrations:
            try:
                await conn.execute(text(stmt))
            except Exception as e:
                logging.getLogger(__name__).warning(
                    f"Migration stmt failed (may be OK): {stmt}: {e}"
                )

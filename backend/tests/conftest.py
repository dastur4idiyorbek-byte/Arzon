import os
import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_arzon.db")
os.environ.setdefault("JWT_SECRET", "test-secret")

from backend.app.database import Base, engine
from backend.app.main import app


@pytest.fixture(autouse=True)
def clean_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def yetkazish():
    """Yetkazib berish standart o'chiq — kuryer testlari uchun yoqib qo'yamiz."""
    from backend.app.database import SessionLocal
    from backend.app.models import PlatformaSozlama
    with SessionLocal() as db:
        db.add(PlatformaSozlama(faqat_platforma_kuryeri=False, yetkazish_yoqilgan=True))
        db.commit()

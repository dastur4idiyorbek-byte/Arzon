"""Demo ma'lumotlar bilan bazani to'ldirish (lokal test uchun).

Ishga tushirish (loyiha ildizidan):
    python backend/seed.py

Aslida demo ma'lumotlar app/seed_data.py da; bu skript uni chaqiradi.
Do'konlar allaqachon bo'lса — qayta yaratmaydi.
"""
from app.database import SessionLocal, init_db
from app.seed_data import DEMO, seed_if_empty


def main() -> None:
    init_db()
    db = SessionLocal()
    try:
        created = seed_if_empty(db)
        if created:
            for d in DEMO:
                print(f"✓ Do'kon '{d['nomi']}' ({len(d['products'])} ta mahsulot)")
            print("\nDemo ma'lumotlar tayyor.")
        else:
            print("Bazада allaqachon do'konlar bor — seed o'tkazib yuborildi.")
    finally:
        db.close()


if __name__ == "__main__":
    main()

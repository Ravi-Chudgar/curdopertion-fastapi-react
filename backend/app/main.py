import os
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, inspect, text
from sqlalchemy.orm import Session

from .auth import (
    create_access_token,
    get_current_admin,
    get_current_user,
    get_password_hash,
    verify_password,
)
from .database import Base, SessionLocal, engine, get_db
from .models import Item, User
from .schemas import (
    AdminItemOut,
    AdminUserCreate,
    AdminRoleUpdate,
    AdminSummaryOut,
    AdminUserOut,
    AdminUserUpdate,
    ItemCreate,
    ItemOut,
    ItemUpdate,
    MeResponse,
    TokenResponse,
    UserCreate,
    UserOut,
)


def initialize_database():
    Base.metadata.create_all(bind=engine)

    inspector = inspect(engine)
    user_columns = {column["name"] for column in inspector.get_columns("users")}
    if "is_admin" not in user_columns:
        with engine.begin() as connection:
            connection.execute(
                text("ALTER TABLE users ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT 0")
            )


def seed_default_admin():
    admin_email = os.getenv("DEFAULT_ADMIN_EMAIL")
    admin_password = os.getenv("DEFAULT_ADMIN_PASSWORD")
    if not admin_email or not admin_password:
        return

    db = SessionLocal()
    try:
        admin_user = db.query(User).filter(User.email == admin_email).first()
        hashed_password = get_password_hash(admin_password)

        if admin_user:
            admin_user.is_admin = True
            admin_user.hashed_password = hashed_password
        else:
            admin_user = User(
                email=admin_email,
                hashed_password=hashed_password,
                is_admin=True,
            )
            db.add(admin_user)

        db.commit()
    finally:
        db.close()


initialize_database()
seed_default_admin()

app = FastAPI(title="FastAPI CRUD with JWT Auth")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def health_check():
    return {"message": "API is running"}


@app.post("/auth/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    exists = db.query(User).filter(User.email == payload.email).first()
    if exists:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(email=payload.email, hashed_password=get_password_hash(payload.password))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.post("/auth/token", response_model=TokenResponse)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == form_data.username).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    previous_login = user.last_login
    now = datetime.now(timezone.utc)
    user.last_login = now
    db.commit()

    token = create_access_token({"sub": user.email})

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        email=user.email,
        is_admin=user.is_admin,
        current_time=now,
        last_login=previous_login,
    )


@app.get("/auth/me", response_model=MeResponse)
def me(current_user: User = Depends(get_current_user)):
    return MeResponse(
        email=current_user.email,
        is_admin=current_user.is_admin,
        current_time=datetime.now(timezone.utc),
        last_login=current_user.last_login,
    )


@app.get("/items", response_model=list[ItemOut])
def list_items(
    db: Session = Depends(get_db), current_user: User = Depends(get_current_user)
):
    return db.query(Item).filter(Item.owner_id == current_user.id).all()


@app.post("/items", response_model=ItemOut, status_code=status.HTTP_201_CREATED)
def create_item(
    payload: ItemCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = Item(
        title=payload.title,
        description=payload.description,
        owner_id=current_user.id,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@app.put("/items/{item_id}", response_model=ItemOut)
def update_item(
    item_id: int,
    payload: ItemUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = db.query(Item).filter(Item.id == item_id, Item.owner_id == current_user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    item.title = payload.title
    item.description = payload.description
    db.commit()
    db.refresh(item)
    return item


@app.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(
    item_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = db.query(Item).filter(Item.id == item_id, Item.owner_id == current_user.id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    db.delete(item)
    db.commit()
    return None


@app.get("/admin/summary", response_model=AdminSummaryOut)
def admin_summary(
    db: Session = Depends(get_db), _: User = Depends(get_current_admin)
):
    return AdminSummaryOut(
        user_count=db.query(func.count(User.id)).scalar() or 0,
        admin_count=db.query(func.count(User.id)).filter(User.is_admin.is_(True)).scalar() or 0,
        item_count=db.query(func.count(Item.id)).scalar() or 0,
    )


@app.get("/admin/users", response_model=list[AdminUserOut])
def admin_list_users(
    db: Session = Depends(get_db), _: User = Depends(get_current_admin)
):
    rows = (
        db.query(
            User.id,
            User.email,
            User.is_admin,
            User.last_login,
            func.count(Item.id).label("item_count"),
        )
        .outerjoin(Item, Item.owner_id == User.id)
        .group_by(User.id)
        .order_by(User.id.asc())
        .all()
    )

    return [
        AdminUserOut(
            id=row.id,
            email=row.email,
            is_admin=row.is_admin,
            last_login=row.last_login,
            item_count=row.item_count,
        )
        for row in rows
    ]


@app.post("/admin/users", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def admin_create_user(
    payload: AdminUserCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    exists = db.query(User).filter(User.email == payload.email).first()
    if exists:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=payload.email,
        hashed_password=get_password_hash(payload.password),
        is_admin=payload.is_admin,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@app.put("/admin/users/{user_id}", response_model=UserOut)
def admin_update_user(
    user_id: int,
    payload: AdminUserUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    duplicate = (
        db.query(User)
        .filter(User.email == payload.email, User.id != user_id)
        .first()
    )
    if duplicate:
        raise HTTPException(status_code=400, detail="Email already registered")

    if current_admin.id == user.id and not payload.is_admin:
        raise HTTPException(status_code=400, detail="You cannot remove your own admin role")

    user.email = payload.email
    user.is_admin = payload.is_admin
    if payload.password:
        user.hashed_password = get_password_hash(payload.password)

    db.commit()
    db.refresh(user)
    return user


@app.put("/admin/users/{user_id}/role", response_model=UserOut)
def admin_update_user_role(
    user_id: int,
    payload: AdminRoleUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if current_admin.id == user.id and not payload.is_admin:
        raise HTTPException(status_code=400, detail="You cannot remove your own admin role")

    user.is_admin = payload.is_admin
    db.commit()
    db.refresh(user)
    return user


@app.delete("/admin/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if current_admin.id == user.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account")

    db.delete(user)
    db.commit()
    return None


@app.get("/admin/items", response_model=list[AdminItemOut])
def admin_list_items(
    db: Session = Depends(get_db), _: User = Depends(get_current_admin)
):
    rows = (
        db.query(Item.id, Item.title, Item.description, Item.owner_id, User.email.label("owner_email"))
        .join(User, User.id == Item.owner_id)
        .order_by(Item.id.desc())
        .all()
    )

    return [
        AdminItemOut(
            id=row.id,
            title=row.title,
            description=row.description,
            owner_id=row.owner_id,
            owner_email=row.owner_email,
        )
        for row in rows
    ]


@app.delete("/admin/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def admin_delete_item(
    item_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin),
):
    item = db.query(Item).filter(Item.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    db.delete(item)
    db.commit()
    return None

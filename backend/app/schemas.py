from datetime import datetime

from pydantic import BaseModel, EmailStr


class UserCreate(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    email: EmailStr
    is_admin: bool
    last_login: datetime | None = None

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    email: EmailStr
    is_admin: bool
    current_time: datetime
    last_login: datetime | None


class ItemCreate(BaseModel):
    title: str
    description: str = ""


class ItemUpdate(BaseModel):
    title: str
    description: str = ""


class ItemOut(BaseModel):
    id: int
    title: str
    description: str

    class Config:
        from_attributes = True


class MeResponse(BaseModel):
    email: EmailStr
    is_admin: bool
    current_time: datetime
    last_login: datetime | None


class AdminSummaryOut(BaseModel):
    user_count: int
    admin_count: int
    item_count: int


class AdminUserOut(BaseModel):
    id: int
    email: EmailStr
    is_admin: bool
    last_login: datetime | None
    item_count: int


class AdminRoleUpdate(BaseModel):
    is_admin: bool


class AdminUserCreate(BaseModel):
    email: EmailStr
    password: str
    is_admin: bool = False


class AdminUserUpdate(BaseModel):
    email: EmailStr
    password: str | None = None
    is_admin: bool = False


class AdminItemOut(BaseModel):
    id: int
    title: str
    description: str
    owner_id: int
    owner_email: EmailStr

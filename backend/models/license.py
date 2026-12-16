from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

LicenseType = Literal["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "unlimited"]
LicenseStatus = Literal["unused", "redeemed", "revoked"]


# ---- public (device) side ----
class ActivateRequest(BaseModel):
    key: str = Field(min_length=1, max_length=64)


class AccountStatus(BaseModel):
    active: bool
    user_id: Optional[str] = None
    credits: int = 0
    unlimited: bool = False
    access_revoked: bool = False
    exhausted: bool = False
    exports_used: int = 0
    licenses: list["MyLicense"] = []


class MyLicense(BaseModel):
    license_id: str
    key_hint: str
    license_type: LicenseType
    credits: Optional[int]
    status: LicenseStatus
    redeemed_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None


class ActivateResponse(BaseModel):
    result: Literal["activated", "device_added"]
    message: str
    account: AccountStatus
    device_token: Optional[str] = None


# ---- admin side ----
class GenerateRequest(BaseModel):
    license_type: LicenseType
    count: int = Field(ge=1, le=100)
    expires_at: Optional[datetime] = None
    device_limit: int = Field(default=1, ge=1, le=10)


class GeneratedKey(BaseModel):
    id: str
    key: str
    license_type: LicenseType
    credits: Optional[int]


class GenerateResponse(BaseModel):
    keys: list[GeneratedKey]


class AdminLicense(BaseModel):
    id: str
    key_hint: str
    license_type: LicenseType
    credits: Optional[int]
    status: LicenseStatus
    expired: bool
    created_at: datetime
    expires_at: Optional[datetime] = None
    redeemed_by: Optional[str] = None
    redeemed_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    device_limit: int = 1
    activated_devices: int = 0
    user_credits: Optional[int] = None
    user_unlimited: Optional[bool] = None


class LicensePatch(BaseModel):
    expires_at: Optional[datetime] = None
    clear_expiry: bool = False
    device_limit: Optional[int] = Field(default=None, ge=1, le=10)


class ExtendRequest(BaseModel):
    days: int = Field(ge=1, le=3650)


class AdminUser(BaseModel):
    user_id: str
    credits: int
    unlimited: bool
    admin_unlimited: bool
    access_revoked: bool
    exports_used: int
    license_count: int
    device_count: int
    created_at: datetime
    last_seen: Optional[datetime] = None


class HistoryEvent(BaseModel):
    id: str
    user_id: Optional[str] = None
    license_id: Optional[str] = None
    event: str
    detail: str = ""
    created_at: datetime


class DeviceInfo(BaseModel):
    id: str
    user_agent: str = ""
    created_at: datetime
    last_seen: Optional[datetime] = None


class AdminUserDetail(BaseModel):
    user: AdminUser
    licenses: list[AdminLicense]
    history: list[HistoryEvent]
    devices: list[DeviceInfo]


class CreditAdjust(BaseModel):
    delta: int = Field(ge=-100000, le=100000)


class ToggleRequest(BaseModel):
    enabled: bool


class AdminMe(BaseModel):
    email: str
    role: Literal["admin"]


class AdminStats(BaseModel):
    total_keys: int
    unused_keys: int
    redeemed_keys: int
    revoked_keys: int
    users: int
    exports: int


AccountStatus.model_rebuild()


class ExportSettings(BaseModel):
    """Editable pop-up settings sent with an MP4 export (always green screen, Follow -> Following)."""
    username: str = Field(min_length=1, max_length=60)
    pfpSize: float = Field(73, ge=30, le=110)
    pfpZoom: float = Field(1, ge=1, le=4)
    pfpPanX: float = Field(0, ge=-100, le=100)
    pfpPanY: float = Field(0, ge=-100, le=100)
    pfpOffsetX: float = Field(0, ge=-40, le=40)
    pfpOffsetY: float = Field(0, ge=-30, le=30)
    widthAdjust: float = Field(0, ge=-25, le=400)
    height: float = Field(118, ge=86, le=170)
    scale: float = Field(1, ge=0.4, le=2)
    posX: float = Field(0, ge=-700, le=700)
    posY: float = Field(0, ge=-1000, le=160)
    anchor: Literal["left", "center"] = "left"

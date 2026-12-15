"""Mint a 1h Clerk session token for the QA admin test user (dev instance only)."""
import os, requests
from dotenv import load_dotenv
load_dotenv('/app/backend/.env')
H = {"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app", "Content-Type": "application/json"}
uid = requests.get("https://api.clerk.com/v1/users", headers=H, params={"email_address": "qa-admin+clerk_test@example.com"}).json()[0]["id"]
sid = requests.post("https://api.clerk.com/v1/sessions", headers=H, json={"user_id": uid}).json()["id"]
print(requests.post(f"https://api.clerk.com/v1/sessions/{sid}/tokens", headers=H, json={"expires_in_seconds": 3600}).json()["jwt"])

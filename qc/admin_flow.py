import requests, json
B="http://localhost:8001/api"; T=open('/app/qc/.qa_token').read().strip(); A={"Authorization":f"Bearer {T}"}
import subprocess, glob
_orig=requests.Session.post
def _post(self,url,*a,**k):
    r=_orig(self,url,*a,**k)
    if 'tp_device' in r.cookies: self.headers['Cookie']='tp_device='+r.cookies['tp_device']
    return r
requests.Session.post=_post
frames=sorted(glob.glob('/tmp/exf/*.png'))
def export(s, n=None):
    files=[('frames',(f.split('/')[-1],open(f,'rb'),'image/png')) for f in frames]
    r=s.post(f"{B}/exports",files=files,data={"offset_x":250,"offset_y":900,"background":"green"}); return r.status_code
ok=True
results={}
for t in ["1","2","3","4","5","6","7","8","9","10","unlimited"]:
    g=requests.post(f"{B}/admin/licenses/generate",headers=A,json={"license_type":t,"count":1}).json()
    key=g["keys"][0]["key"]
    s=requests.Session(); s.headers["X-Forwarded-For"]=f"10.9.{len(results)}.1"
    r=s.post(f"{B}/license/activate",json={"key":key}); assert r.status_code==200, r.text
    n=0
    limit = 12 if t=="unlimited" else int(t)+1
    codes=[export(s) for _ in range(limit)] if t in ("1","2","10","unlimited") else None
    me=s.get(f"{B}/license/me").json()
    if codes is None:
        # quick tier check w/o encoding all: verify balance equals tier
        results[t]=("credits", me["credits"]); ok &= me["credits"]==int(t)
    else:
        succ=codes.count(200); results[t]=("exports ok",succ,"then",codes[-1], "left", me["credits"], me["unlimited"])
        ok &= (succ==12 if t=="unlimited" else (succ==int(t) and codes[-1]==402))
    # second account cannot redeem same key
    s2=requests.Session(); s2.headers["X-Forwarded-For"]=f"10.8.{len(results)}.1"
    r2=s2.post(f"{B}/license/activate",json={"key":key}); ok &= r2.status_code==409 and r2.json()["detail"]["message"]=="This license key has already been used."
    r3=s.post(f"{B}/license/activate",json={"key":key}); ok &= r3.status_code==409
print(json.dumps(results)); print("tiers+one-time ok:", ok)
# multiple keys stack 3+5
s=requests.Session(); s.headers["X-Forwarded-For"]="10.7.0.1"
for t in ["3","5"]:
    k=requests.post(f"{B}/admin/licenses/generate",headers=A,json={"license_type":t,"count":1}).json()["keys"][0]["key"]; s.post(f"{B}/license/activate",json={"key":k})
me=s.get(f"{B}/license/me").json(); print("3+5 =",me["credits"]); uid=me["user_id"]
# bulk + revoke unused
bulk=requests.post(f"{B}/admin/licenses/generate",headers=A,json={"license_type":"4","count":5}).json()["keys"]; print("bulk", len(bulk), len({k['key'] for k in bulk}))
rv=requests.post(f"{B}/admin/licenses/{bulk[0]['id']}/revoke",headers=A); print("revoke", rv.status_code, rv.json()["status"])
r=requests.post(f"{B}/license/activate",json={"key":bulk[0]["key"]},headers={"X-Forwarded-For":"10.6.0.1"}); print("revoked redeem", r.status_code, r.json()["detail"]["message"])
# search by full key / filters
print("search", len(requests.get(f"{B}/admin/licenses",headers=A,params={"q":bulk[1]["key"]}).json()), "filter unused type4", len(requests.get(f"{B}/admin/licenses",headers=A,params={"license_type":"4","status":"unused"}).json()))
# expiry set to past -> blocks; extend -> works
lid=bulk[1]["id"]
requests.patch(f"{B}/admin/licenses/{lid}",headers=A,json={"expires_at":"2020-01-01T00:00:00Z","device_limit":2})
r=requests.post(f"{B}/license/activate",json={"key":bulk[1]["key"]},headers={"X-Forwarded-For":"10.6.0.2"}); print("expired", r.status_code, r.json()["detail"]["code"])
e=requests.post(f"{B}/admin/licenses/{lid}/extend",headers=A,json={"days":30}).json(); print("extended to", e["expires_at"], "limit", e["device_limit"])
s9=requests.Session(); s9.headers["X-Forwarded-For"]="10.6.0.3"
print("after extend", s9.post(f"{B}/license/activate",json={"key":bulk[1]["key"]}).status_code)
s10=requests.Session(); s10.headers["X-Forwarded-For"]="10.6.0.4"
print("2nd device (limit 2)", s10.post(f"{B}/license/activate",json={"key":bulk[1]["key"]}).json().get("result"))
s11=requests.Session(); s11.headers["X-Forwarded-For"]="10.6.0.5"
print("3rd device", s11.post(f"{B}/license/activate",json={"key":bulk[1]["key"]}).status_code)
# user mgmt
print("users search", len(requests.get(f"{B}/admin/users",headers=A,params={"q":uid[:8]}).json()))
print("+2", requests.post(f"{B}/admin/users/{uid}/credits",headers=A,json={"delta":2}).json()["credits"])
print("-100", requests.post(f"{B}/admin/users/{uid}/credits",headers=A,json={"delta":-100}).status_code)
print("unl on", requests.post(f"{B}/admin/users/{uid}/unlimited",headers=A,json={"enabled":True}).json()["unlimited"], s.get(f"{B}/license/me").json()["unlimited"])
print("unl off", requests.post(f"{B}/admin/users/{uid}/unlimited",headers=A,json={"enabled":False}).json()["unlimited"])
print("access off", requests.post(f"{B}/admin/users/{uid}/access",headers=A,json={"enabled":False}).json()["access_revoked"], "me.active", s.get(f"{B}/license/me").json()["active"], "export", export(s))
requests.post(f"{B}/admin/users/{uid}/access",headers=A,json={"enabled":True})
d=requests.get(f"{B}/admin/users/{uid}",headers=A).json(); print("detail licenses", len(d["licenses"]), "history", [h["event"] for h in d["history"]][:6])
# user can't self-modify: no such public route
print("self-modify attempts", s.post(f"{B}/admin/users/{uid}/credits",json={"delta":50}).status_code, s.patch(f"{B}/license/me",json={"credits":99}).status_code)
print("stats", requests.get(f"{B}/admin/stats",headers=A).json())

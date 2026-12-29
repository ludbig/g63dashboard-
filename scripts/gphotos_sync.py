#!/usr/bin/env python3
"""Reconcilia un álbum compartido de Google Fotos con una carpeta local + manifest.

- Identidad estable: sha256 del token de la URL lh3.googleusercontent.com/pw/<TOKEN>.
- Nunca borra ni toca el estado local si el inventario remoto no se completó entero.
- stdlib only (Python 3.9+). El enlace compartido NUNCA se imprime.
"""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from http.cookiejar import CookieJar
from pathlib import Path

USER_AGENT = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/120.0 Safari/537.36")
PW_RE = re.compile(r"https://lh3\.googleusercontent\.com/pw/([A-Za-z0-9_-]+)")
FSID_RE = re.compile(r'"FdrFJe":"(-?\d+)"')
BL_RE = re.compile(r"(boq_photosuiserver_[0-9._a-zA-Z]+)")
CURSOR_RE = re.compile(r'"(AH_uQ[A-Za-z0-9_-]{20,})"')
DISPOSITION_RE = re.compile(r'filename="([^"]+)"')
SERVABLE = ("jpg", "png", "webp")
_opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CookieJar()))


class SyncError(RuntimeError):
    """Error que NO debe provocar cambios locales."""


def fetch(url: str, data: bytes | None = None, headers: dict | None = None, timeout: int = 60):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT, **(headers or {})})
    with _opener.open(req, timeout=timeout) as resp:
        return resp.read(), dict(resp.headers)


def item_id(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()[:16]


def ext_from_magic(data: bytes) -> str | None:
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[4:8] == b"ftyp" and data[8:12] in (b"heic", b"heix", b"mif1", b"hevc", b"heif"):
        return "heic"
    return None


def resolve_share_link(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with _opener.open(req, timeout=30) as resp:
        return resp.geturl()


def _fetch_page(album_id, key, fsid, bl, cursor, reqid):
    freq = json.dumps([[[ "snAcKc", json.dumps([album_id, cursor, None, key]), None, "generic"]]])
    body = urllib.parse.urlencode({"f.req": freq}).encode()
    qs = urllib.parse.urlencode({
        "rpcids": "snAcKc", "source-path": f"/share/{album_id}", "f.sid": fsid, "bl": bl,
        "hl": "en-US", "soc-app": 165, "soc-platform": 1, "soc-device": 1, "_reqid": reqid, "rt": "c",
    })
    raw, _ = fetch(f"https://photos.google.com/_/PhotosUi/data/batchexecute?{qs}", data=body, headers={
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        "X-Same-Domain": "1", "Origin": "https://photos.google.com", "Referer": "https://photos.google.com/",
    })
    text = raw.decode("utf-8", "replace")
    idx = text.find('[[\"wrb.fr\"')
    if idx == -1:
        return [], None
    payload = json.loads(json.JSONDecoder().raw_decode(text, idx)[0][0][2])
    return [item[1][0] for item in (payload[1] or [])], payload[2]


def collect_inventory(share_url: str) -> list[str]:
    """Devuelve los tokens del álbum COMPLETO. SyncError si el origen no es fiable."""
    html = fetch(share_url)[0].decode("utf-8", "ignore")
    tokens = list(dict.fromkeys(PW_RE.findall(html)))
    parsed = urllib.parse.urlparse(share_url)
    album_id = parsed.path.rsplit("/", 1)[-1]
    key = urllib.parse.parse_qs(parsed.query).get("key", [""])[0]
    fsid_m, bl_m, cursor_m = FSID_RE.search(html), BL_RE.search(html), CURSOR_RE.search(html)
    if not tokens and not (fsid_m and cursor_m):
        raise SyncError("el álbum no devolvió ni fotos ni paginación: origen no fiable")
    if fsid_m and bl_m and cursor_m:
        seen, cursor, reqid = set(tokens), cursor_m.group(1), 100000
        while cursor:
            urls, cursor = _fetch_page(album_id, key, fsid_m.group(1), bl_m.group(1), cursor, reqid)
            reqid += 1
            nuevos = 0
            for u in urls:
                m = PW_RE.search(u)
                if m and m.group(1) not in seen:
                    seen.add(m.group(1)); tokens.append(m.group(1)); nuevos += 1
            if nuevos == 0 and not urls and not cursor:
                break
            time.sleep(0.2)
    if len(tokens) != len(set(tokens)):
        raise SyncError("tokens duplicados en el inventario")
    return tokens


def reconcile(remote_ids: set[str], manifest: dict, allow_empty: bool = False,
              existing_files: set[str] | None = None) -> dict:
    items = manifest.get("items", {})
    if not remote_ids and not allow_empty:
        raise SyncError("inventario remoto vacío: se interpreta como fallo, no como borrado")
    download = set(set(remote_ids) - set(items))
    keep = set(remote_ids) & set(items)
    if existing_files is not None:
        perdidas = {_id for _id in keep if items[_id]["file"] not in existing_files}
        download |= perdidas
        keep -= perdidas
    return {
        "download": sorted(download),
        "keep": sorted(keep),
        "delete": sorted(set(items) - set(remote_ids)),
    }


def download_item(token: str, dest: Path) -> dict:
    # Render de 1600 px en vez del original (=d): 2.5 MB→~400 KB. El marco es 1280×800
    # y con originales el túnel los pintaba en barras (cambio "lento"). Los originales
    # siguen vivos en Google Fotos; aquí solo interesa la visualización.
    data, headers = fetch(f"https://lh3.googleusercontent.com/pw/{token}=s1600")
    ext = ext_from_magic(data)
    if ext is None:
        raise SyncError(f"archivo no reconocido para item {item_id(token)[:8]}…")
    cd = headers.get("Content-Disposition", "")
    m = DISPOSITION_RE.search(cd)
    title = re.sub(r"\.[A-Za-z0-9]{2,4}$", "", m.group(1)) if m else token[:12]
    _id = item_id(token)
    tmp = dest / ".tmp" / f"{_id}.{ext}"
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.write_bytes(data)
    os.replace(tmp, dest / f"{_id}.{ext}")
    return {"file": f"{_id}.{ext}", "title": title,
            "sha256": hashlib.sha256(data).hexdigest(),
            "synced_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}


def load_manifest(path: Path) -> dict:
    try:
        raw = json.loads(path.read_text())
        if raw.get("version") == 1 and isinstance(raw.get("items"), dict):
            return raw
    except (FileNotFoundError, json.JSONDecodeError):
        pass
    return {"version": 1, "items": {}}


def save_manifest(path: Path, manifest: dict) -> None:
    tmp = path.with_name("manifest.json.tmp")
    tmp.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    os.replace(tmp, path)


def main() -> int:
    repo = Path(__file__).resolve().parents[1]
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--url-file", default=str(repo / "secrets" / "gphotos-album.url"))
    ap.add_argument("--dest", default=str(repo / "data" / "photos" / "google-album"))
    ap.add_argument("--allow-empty", action="store_true", help="permitir vaciar por álbum realmente vacío")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    dest = Path(args.dest)
    dest.mkdir(parents=True, exist_ok=True)
    lock = open(dest / ".sync.lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("otra sincronización en curso; salgo sin tocar nada")
        return 0

    started = time.time()
    try:
        url = Path(args.url_file).read_text().strip()
        if not url.startswith("https://"):
            raise SyncError("gphotos-album.url no contiene un enlace https")
        if "goo.gl" in url:
            url = resolve_share_link(url)
        tokens = collect_inventory(url)
        ids = [item_id(t) for t in tokens]
        manifest = load_manifest(dest / "manifest.json")
        existing = {f.name for f in dest.iterdir() if f.is_file()}
        plan = reconcile(set(ids), manifest, allow_empty=args.allow_empty, existing_files=existing)
        if args.dry_run:
            print(f"dry-run: inventario={len(ids)} altas={len(plan['download'])} "
                  f"bajas={len(plan['delete'])} intactas={len(plan['keep'])}")
            return 0

        by_id = dict(zip(ids, tokens))
        items = manifest["items"]
        for _id in plan["download"]:
            entry = download_item(by_id[_id], dest)
            items[_id] = entry
            if entry["file"].rsplit(".", 1)[-1].lower() not in SERVABLE:
                print(f"aviso: {_id} en formato no navegable ({entry['file'].rsplit('.', 1)[-1]})")

        # Bajas: solo tras inventario completo + descargas validadas
        for _id in plan["delete"]:
            f = dest / items[_id]["file"]
            if f.exists():
                f.unlink()
            del items[_id]
        # Huérfanos: ficheros de extensiones gestionadas que no están en el manifest
        conocidos = {e["file"] for e in items.values()}
        for f in dest.iterdir():
            if f.is_file() and f.suffix.lstrip(".").lower() in (*SERVABLE, "heic") and f.name not in conocidos:
                f.unlink()
        save_manifest(dest / "manifest.json", {"version": 1, "items": items,
                                               "last_sync": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())})
        navegables = sum(1 for e in items.values() if e["file"].rsplit(".", 1)[-1].lower() in SERVABLE)
        print(f"sync ok: inventario={len(ids)} altas={len(plan['download'])} bajas={len(plan['delete'])} "
              f"intactas={len(plan['keep'])} navegables={navegables} duracion={time.time() - started:.1f}s")
        return 0
    except SyncError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

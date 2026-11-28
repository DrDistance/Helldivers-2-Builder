#!/usr/bin/env python3
"""
Sync Helldivers 2 loadout catalog and local WebP icons from helldivers-api.dionatha.com.br
(which mirrors helldivers.wiki.gg daily).
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import sys
import urllib.request
from pathlib import Path

BASE_URL = "https://helldivers-api.dionatha.com.br"
ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "src" / "data"
ICONS_DIR = ROOT / "public" / "icons"
ZH_PATH = DATA_DIR / "zh-CN.json"
CATALOG_PATH = DATA_DIR / "catalog.json"

PEN_ORDER = {
    "unarmored": 0,
    "light": 1,
    "medium": 2,
    "heavy": 3,
    "anti_tank_i": 4,
    "anti_tank_ii": 5,
    "anti_tank_iii": 6,
    "anti_tank_iv": 7,
    "anti_tank_v": 8,
}


def fetch_json(path: str) -> dict:
    url = f"{BASE_URL}{path}"
    req = urllib.request.Request(url, headers={"User-Agent": "HD2BuilderSync/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def normalize_source(src: dict | None) -> dict:
    if not src:
        return {"type": "other", "label": "Unknown", "warbondId": None}
    return {
        "type": src.get("type") or "other",
        "label": src.get("label") or "",
        "warbondId": src.get("warbondId"),
    }


def detect_penetration(item: dict) -> str:
    best = "light"
    best_rank = 0
    for atk in item.get("attacks") or []:
        pen = (atk.get("penetration") or {}).get("direct")
        if pen and pen in PEN_ORDER:
            if PEN_ORDER[pen] > best_rank:
                best_rank = PEN_ORDER[pen]
                best = pen
    traits = set(item.get("traitIds") or [])
    if best_rank < PEN_ORDER["anti_tank_i"] and "anti-tank" in traits:
        best = "anti_tank_i"
        best_rank = PEN_ORDER["anti_tank_i"]
    elif best_rank < PEN_ORDER["heavy"] and "heavy-armor-penetrating" in traits:
        best = "heavy"
        best_rank = PEN_ORDER["heavy"]
    elif best_rank < PEN_ORDER["medium"] and "medium-armor-penetrating" in traits:
        best = "medium"
        best_rank = PEN_ORDER["medium"]
    return best


def detect_elements(item: dict) -> list[str]:
    traits = set(item.get("traitIds") or [])
    text = f"{item.get('name', '')} {item.get('description', '')}".lower()
    atk_types = " ".join(
        ((atk.get("damage") or {}).get("type") or "").lower()
        for atk in (item.get("attacks") or [])
    )
    elements: list[str] = []
    if "incendiary" in traits or "fire" in traits or "fire" in atk_types or "flame" in text or "napalm" in text or "thermite" in text:
        elements.append("fire")
    if "caustic" in traits or "gas" in traits or "gas" in atk_types or "sterilizer" in text:
        elements.append("gas")
    if "arc" in traits or "arc" in atk_types or "tesla" in text or "stun" in traits:
        elements.append("arc")
    if "explosive" in traits or "explosion" in atk_types:
        elements.append("explosive")
    return elements


def max_demolition(item: dict) -> int:
    best = 0
    for atk in item.get("attacks") or []:
        d = (atk.get("forces") or {}).get("demolition")
        if isinstance(d, (int, float)) and d > best:
            best = int(d)
    return best


def compute_weapon_capabilities(item: dict) -> dict:
    pen = detect_penetration(item)
    traits = set(item.get("traitIds") or [])
    demo_force = max_demolition(item)
    anti_tank = pen.startswith("anti_tank") or "anti-tank" in traits
    heavy_pen = anti_tank or pen == "heavy" or "heavy-armor-penetrating" in traits
    demolition = (
        demo_force >= 20
        or (item.get("category") == "throwable" and "explosive" in traits)
        or "explosive" in traits and demo_force >= 15
    )
    crowd_control = (
        item.get("category") in ("primary", "throwable")
        or "stun" in traits
        or "incendiary" in traits
        or "caustic" in traits
    )
    return {
        "maxPenetration": pen,
        "antiTank": anti_tank,
        "heavyPen": heavy_pen,
        "demolition": demolition,
        "crowdControl": crowd_control,
        "elements": detect_elements(item),
    }


def compute_stratagem_capabilities(item: dict) -> dict:
    pen = detect_penetration(item)
    traits = set(item.get("traitIds") or [])
    demo_force = max_demolition(item)
    kind = item.get("kind") or ""
    permit = item.get("permitType") or ""
    uses_backpack = "backpack" in traits or kind == "backpack"
    is_exosuit = item["id"].startswith("exo-") or "exosuit" in item.get("name", "").lower()
    is_vehicle = kind == "vehicle"
    anti_tank = (
        pen.startswith("anti_tank")
        or "anti-tank" in traits
        or (permit == "offensive" and demo_force >= 40)
    )
    heavy_pen = anti_tank or pen == "heavy" or "heavy-armor-penetrating" in traits
    demolition = demo_force >= 20 or (kind in ("eagle", "orbital") and demo_force >= 20)
    crowd_control = (
        kind in ("sentry", "emplacement", "eagle", "orbital")
        or "stun" in traits
        or "incendiary" in traits
        or "caustic" in traits
        or "anti-personnel" in traits
    )
    return {
        "usesBackpack": uses_backpack,
        "isExosuit": is_exosuit,
        "isVehicle": is_vehicle,
        "antiTank": anti_tank,
        "heavyPen": heavy_pen,
        "demolition": demolition,
        "crowdControl": crowd_control,
        "elements": detect_elements(item),
    }


def download_icon(task: tuple[str, str, Path, bool]) -> tuple[str, bool, str | None]:
    item_id, remote_url, dest_path, force = task
    if dest_path.exists() and not force and dest_path.stat().st_size > 0:
        return (item_id, True, None)
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    try:
        req = urllib.request.Request(remote_url, headers={"User-Agent": "HD2BuilderSync/1.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = resp.read()
        dest_path.write_bytes(data)
        return (item_id, True, None)
    except Exception as exc:
        return (item_id, False, repr(exc))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="Re-download existing icons")
    parser.add_argument("--skip-zh", action="store_true", help="Skip syncing zh-CN.json from helldivers.wiki.gg/zh")
    parser.add_argument("--fill-missing-zh", action="store_true", help="Append English fallback entries to zh-CN.json for new IDs")
    args = parser.parse_args()

    print("Fetching metadata from helldivers-api.dionatha.com.br...")
    meta = fetch_json("/v1/meta.json")
    raw_weapons = fetch_json("/v1/weapons.json")["data"]
    raw_stratagems = fetch_json("/v1/stratagems.json")["data"]
    raw_armors = fetch_json("/v1/armors.json")["data"]
    raw_passives = fetch_json("/v1/passives.json")["data"]
    raw_boosters = fetch_json("/v1/boosters.json")["data"]
    raw_warbonds = fetch_json("/v1/warbonds.json")["data"]
    raw_traits = fetch_json("/v1/weapon-traits.json")["data"]

    download_tasks: list[tuple[str, str, Path, bool]] = []

    def register_icon(collection: str, item: dict) -> tuple[str, str, str]:
        img = item.get("image") or {}
        rel_url = img.get("url") or ""
        remote_url = f"{BASE_URL}{rel_url}" if rel_url.startswith("/") else rel_url
        wiki_file = img.get("wikiFile") or ""
        local_rel = f"icons/{collection}/{item['id']}.webp"
        if remote_url:
            download_tasks.append((f"{collection}/{item['id']}", remote_url, ROOT / "public" / local_rel, args.force))
        return local_rel, remote_url, wiki_file

    warbonds = []
    for w in raw_warbonds:
        if w.get("upcoming"):
            continue
        local_icon, remote_icon, wiki_file = register_icon("warbonds", w)
        warbonds.append({
            "id": w["id"],
            "name": w["name"],
            "type": w.get("type") or "premium",
            "releaseDate": w.get("releaseDate"),
            "localIcon": local_icon,
            "remoteIcon": remote_icon,
            "wikiFile": wiki_file,
            "wikiUrl": (w.get("wiki") or {}).get("url") or "",
        })

    passives = []
    for p in raw_passives:
        if p.get("upcoming"):
            continue
        local_icon, remote_icon, wiki_file = register_icon("passives", p)
        passives.append({
            "id": p["id"],
            "name": p["name"],
            "description": p.get("description") or "",
            "effects": p.get("effects") or [],
            "localIcon": local_icon,
            "remoteIcon": remote_icon,
            "wikiFile": wiki_file,
            "wikiUrl": (p.get("wiki") or {}).get("url") or "",
        })

    boosters = []
    for b in raw_boosters:
        if b.get("upcoming"):
            continue
        local_icon, remote_icon, wiki_file = register_icon("boosters", b)
        boosters.append({
            "id": b["id"],
            "name": b["name"],
            "description": b.get("description") or "",
            "effect": b.get("effect") or "",
            "source": normalize_source(b.get("source")),
            "localIcon": local_icon,
            "remoteIcon": remote_icon,
            "wikiFile": wiki_file,
            "wikiUrl": (b.get("wiki") or {}).get("url") or "",
        })

    armors = []
    for a in raw_armors:
        if a.get("upcoming"):
            continue
        local_icon, remote_icon, wiki_file = register_icon("armors", a)
        armors.append({
            "id": a["id"],
            "name": a["name"],
            "description": a.get("description") or "",
            "weight": a.get("weight") or "medium",
            "armorRating": a.get("armorRating") or 100,
            "speed": a.get("speed") or 500,
            "staminaRegen": a.get("staminaRegen") or 100,
            "passiveId": a.get("passiveId") or "",
            "source": normalize_source(a.get("source")),
            "localIcon": local_icon,
            "remoteIcon": remote_icon,
            "wikiFile": wiki_file,
            "wikiUrl": (a.get("wiki") or {}).get("url") or "",
        })

    weapons = []
    for w in raw_weapons:
        if w.get("upcoming"):
            continue
        if w.get("category") not in ("primary", "secondary", "throwable"):
            continue
        local_icon, remote_icon, wiki_file = register_icon("weapons", w)
        weapons.append({
            "id": w["id"],
            "name": w["name"],
            "aliases": w.get("aliases") or [],
            "description": w.get("description") or "",
            "category": w["category"],
            "subcategory": w.get("subcategory") or "",
            "traitIds": w.get("traitIds") or [],
            "source": normalize_source(w.get("source")),
            "localIcon": local_icon,
            "remoteIcon": remote_icon,
            "wikiFile": wiki_file,
            "wikiUrl": (w.get("wiki") or {}).get("url") or "",
            "capabilities": compute_weapon_capabilities(w),
        })

    stratagems = []
    for s in raw_stratagems:
        if s.get("upcoming"):
            continue
        if s.get("availability") != "loadout":
            continue
        local_icon, remote_icon, wiki_file = register_icon("stratagems", s)
        stratagems.append({
            "id": s["id"],
            "name": s["name"],
            "aliases": s.get("aliases") or [],
            "description": s.get("description") or "",
            "permitType": s.get("permitType") or "supply",
            "kind": s.get("kind") or "support_weapon",
            "code": s.get("code") or [],
            "cooldownS": s.get("cooldownS"),
            "uses": s.get("uses"),
            "traitIds": s.get("traitIds") or [],
            "source": normalize_source(s.get("source")),
            "localIcon": local_icon,
            "remoteIcon": remote_icon,
            "wikiFile": wiki_file,
            "wikiUrl": (s.get("wiki") or {}).get("url") or "",
            "capabilities": compute_stratagem_capabilities(s),
        })

    traits = [
        {
            "id": t["id"],
            "name": t["name"],
            "description": t.get("description") or "",
        }
        for t in raw_traits
    ]

    catalog = {
        "meta": {
            "dataVersion": meta.get("dataVersion", ""),
            "generatedAt": meta.get("generatedAt", ""),
            "sourceUrl": (meta.get("source") or {}).get("url", "https://helldivers.wiki.gg"),
        },
        "warbonds": warbonds,
        "passives": passives,
        "boosters": boosters,
        "armors": armors,
        "weapons": weapons,
        "stratagems": stratagems,
        "traits": traits,
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CATALOG_PATH.write_text(json.dumps(catalog, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"Wrote {CATALOG_PATH.relative_to(ROOT)}: "
        f"warbonds={len(warbonds)}, passives={len(passives)}, boosters={len(boosters)}, "
        f"armors={len(armors)}, weapons={len(weapons)}, stratagems={len(stratagems)}, traits={len(traits)}"
    )

    print(f"Downloading {len(download_tasks)} WebP icons to public/icons/...")
    failures: list[tuple[str, str]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for item_id, ok, err in pool.map(download_icon, download_tasks):
            if not ok:
                failures.append((item_id, err or "unknown error"))

    print(f"Icon sync complete: {len(download_tasks) - len(failures)}/{len(download_tasks)} succeeded, {len(failures)} failed.")
    if failures:
        for item_id, err in failures[:10]:
            print(f"  FAILED: {item_id} -> {err}")
        return 1

    if not args.skip_zh:
        import subprocess
        zh_script = ROOT / "scripts" / "sync-zh-wiki.py"
        if zh_script.exists():
            print("Syncing official Simplified Chinese translations from helldivers.wiki.gg/zh...")
            subprocess.run([sys.executable, str(zh_script)], check=False)

    if ZH_PATH.exists():
        zh = json.loads(ZH_PATH.read_text(encoding="utf-8"))
        added_total = 0
        for col in ("warbonds", "passives", "boosters", "armors", "weapons", "stratagems", "traits"):
            col_map = zh.setdefault(col, {})
            missing = [x for x in catalog[col] if x["id"] not in col_map]
            if missing:
                print(f"WARNING: {len(missing)} {col} IDs missing from zh-CN.json: {[x['id'] for x in missing[:10]]}")
                if args.fill_missing_zh:
                    for item in missing:
                        entry: dict = {"name": item["name"]}
                        if col in ("passives", "boosters"):
                            entry["effect"] = item.get("effect") or item.get("description") or ""
                        if col in ("weapons", "stratagems"):
                            entry["aliases"] = []
                        col_map[item["id"]] = entry
                        added_total += 1
        if args.fill_missing_zh and added_total > 0:
            ZH_PATH.write_text(json.dumps(zh, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"Filled {added_total} fallback entries in {ZH_PATH.relative_to(ROOT)}.")

    return 0


if __name__ == "__main__":
    sys.exit(main())

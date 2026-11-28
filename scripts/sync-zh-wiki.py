#!/usr/bin/env python3
"""
Sync official Simplified Chinese names & descriptions from helldivers.wiki.gg/zh
while preserving community search aliases from src/data/zh-aliases.json.
"""

from __future__ import annotations

import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "src" / "data" / "catalog.json"
ALIASES_PATH = ROOT / "src" / "data" / "zh-aliases.json"
OUT_PATH = ROOT / "src" / "data" / "zh-CN.json"

EN_API = "https://helldivers.wiki.gg/api.php"
ZH_API = "https://helldivers.wiki.gg/zh/api.php"


def fetch_json(base: str, params: dict[str, str]) -> dict:
    url = f"{base}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(url, headers={"User-Agent": "HD2BuilderZhSync/1.0"})
    with urllib.request.urlopen(req, timeout=25) as resp:
        return json.loads(resp.read().decode("utf-8"))


def norm_file(name: str | None) -> str:
    return (name or "").replace(" ", "_").strip().lower()


def has_cjk(text: str) -> bool:
    return any("\u4e00" <= ch <= "\u9fff" for ch in text)


def clean_wikitext(raw: str | None) -> str:
    if not raw:
        return ""
    s = raw
    s = re.sub(r"<ref[^>]*>.*?</ref>", "", s, flags=re.S)
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"</?(span|small|big|b|i|div)[^>]*>", "", s, flags=re.I)
    s = s.replace("'''", "").replace("''", "")
    s = re.sub(r"\[\[[^\]|]+\|([^\]]+)\]\]", r"\1", s)
    s = re.sub(r"\[\[([^\]]+)\]\]", r"\1", s)
    lines = [re.sub(r"\s+", " ", line).strip() for line in s.splitlines()]
    return "\n".join(line for line in lines if line)


def batch_langlinks(items: list[dict]) -> dict[str, str]:
    title_to_id: dict[str, str] = {}
    titles: list[str] = []
    for item in items:
        u = item.get("wikiUrl") or ""
        t = urllib.parse.unquote(u.split("/wiki/")[1].split("#")[0]) if "/wiki/" in u else item["name"]
        title_to_id[t] = item["id"]
        titles.append(t)

    result: dict[str, str] = {}
    for i in range(0, len(titles), 50):
        chunk = titles[i : i + 50]
        data = fetch_json(
            EN_API,
            {
                "action": "query",
                "titles": "|".join(chunk),
                "prop": "langlinks",
                "lllang": "zh",
                "lllimit": "500",
                "redirects": "1",
                "format": "json",
            },
        )
        norm = {n["from"]: n["to"] for n in data.get("query", {}).get("normalized", [])}
        redir = {r["from"]: r["to"] for r in data.get("query", {}).get("redirects", [])}
        by_title: dict[str, str] = {}
        for page in data.get("query", {}).get("pages", {}).values():
            lls = page.get("langlinks", [])
            if lls:
                by_title[page["title"]] = lls[0]["*"]
        for t in chunk:
            cur = redir.get(norm.get(t, t), norm.get(t, t))
            if cur in by_title:
                result[title_to_id[t]] = by_title[cur]
    return result


def sync_warbonds(catalog: dict) -> dict[str, dict]:
    data = fetch_json(
        ZH_API,
        {
            "action": "query",
            "titles": "战争债券",
            "prop": "revisions",
            "rvprop": "content",
            "rvslots": "main",
            "format": "json",
        },
    )
    txt = list(data["query"]["pages"].values())[0]["revisions"][0]["slots"]["main"]["*"]
    by_slug: dict[str, str] = {}
    for line in txt.splitlines():
        m = re.search(r"link=([^|\]]+)\|.*\[\[[^|\]]+\|([^\]]+)\]\]", line)
        if not m:
            continue
        link, zh_short = m.group(1).strip(), m.group(2).strip()
        if "绝地潜兵总动员" in link:
            by_slug["helldivers-mobilize"] = zh_short
            continue
        if "Warhammer_40k" in link:
            by_slug["castellans-creed"] = zh_short
            continue
        slug = (
            link.replace("/zh", "")
            .replace("_Premium_Warbond", "")
            .replace(" Premium Warbond", "")
            .replace("_Legendary_Warbond", "")
            .replace(" Legendary Warbond", "")
            .replace("_Warbond", "")
            .replace("_", "-")
            .replace(" ", "-")
            .replace("'", "")
            .lower()
        )
        by_slug[slug] = zh_short

    out: dict[str, dict] = {}
    for wb in catalog["warbonds"]:
        out[wb["id"]] = {"name": by_slug.get(wb["id"], wb["name"])}
    return out


def sync_passives(catalog: dict) -> dict[str, dict]:
    data = fetch_json(
        ZH_API,
        {
            "action": "cargoquery",
            "tables": "Armor_Passive",
            "fields": "_pageName,title,image,description",
            "limit": "100",
            "format": "json",
        },
    )
    rows = [r["title"] for r in data.get("cargoquery", [])]
    by_img: dict[str, list[dict]] = {}
    for r in rows:
        by_img.setdefault(norm_file(r.get("image")), []).append(r)

    out: dict[str, dict] = {}
    for p in catalog["passives"]:
        candidates = by_img.get(norm_file(p.get("wikiFile")), [])
        chosen = None
        if len(candidates) == 1:
            chosen = candidates[0]
        elif len(candidates) > 1:
            if p["id"].endswith("grenadier"):
                chosen = next((c for c in candidates if "掷弹兵" in (c.get("title") or "")), candidates[0])
            elif p["id"].endswith("hazmat"):
                chosen = next((c for c in candidates if "防化" in (c.get("title") or "")), candidates[0])
            elif p["id"].endswith("reinforced"):
                chosen = next((c for c in candidates if "强化" in (c.get("title") or "")), candidates[0])
            else:
                chosen = candidates[0]

        if chosen:
            out[p["id"]] = {
                "name": chosen.get("title") or p["name"],
                "effect": clean_wikitext(chosen.get("description")),
            }
        else:
            out[p["id"]] = {"name": p["name"], "effect": p.get("description", "")}
    return out


def sync_boosters(catalog: dict, fallback: dict) -> tuple[dict[str, dict], int]:
    data = fetch_json(
        ZH_API,
        {
            "action": "cargoquery",
            "tables": "Boosters",
            "fields": "_pageName,image,description",
            "limit": "100",
            "format": "json",
        },
    )
    by_img = {norm_file(r["title"].get("image")): r["title"] for r in data.get("cargoquery", [])}

    out: dict[str, dict] = {}
    wiki_hits = 0
    for b in catalog["boosters"]:
        row = by_img.get(norm_file(b.get("wikiFile")))
        page_name = (row or {}).get("_pageName") or ""
        if row and has_cjk(page_name):
            wiki_hits += 1
            out[b["id"]] = {
                "name": page_name,
                "effect": clean_wikitext(row.get("description")),
            }
        elif b["id"] in fallback:
            out[b["id"]] = fallback[b["id"]]
        else:
            out[b["id"]] = {"name": b["name"], "effect": b.get("effect", "")}
    return out, wiki_hits


def sync_armors(catalog: dict, fallback: dict) -> tuple[dict[str, dict], int]:
    rows: list[dict] = []
    offset = 0
    while True:
        data = fetch_json(
            ZH_API,
            {
                "action": "cargoquery",
                "tables": "Armor",
                "fields": "_pageName,image,type",
                "limit": "500",
                "offset": str(offset),
                "format": "json",
            },
        )
        batch = [r["title"] for r in data.get("cargoquery", [])]
        rows.extend(batch)
        if len(batch) < 500:
            break
        offset += 500

    by_img = {
        norm_file(r.get("image")): r.get("_pageName")
        for r in rows
        if r.get("type") in ("轻型", "中型", "重型", "Light", "Medium", "Heavy")
        or "armor render" in (r.get("image") or "").lower()
    }

    out: dict[str, dict] = {}
    wiki_hits = 0
    for a in catalog["armors"]:
        zh_name = by_img.get(norm_file(a.get("wikiFile")))
        if zh_name:
            wiki_hits += 1
            out[a["id"]] = {"name": zh_name}
        elif a["id"] in fallback:
            out[a["id"]] = fallback[a["id"]]
        else:
            out[a["id"]] = {"name": a["name"]}
    return out, wiki_hits


def main() -> int:
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    aliases_data = json.loads(ALIASES_PATH.read_text(encoding="utf-8")) if ALIASES_PATH.exists() else {}

    print("Syncing weapons & stratagems langlinks from helldivers.wiki.gg...")
    weapons_ll = batch_langlinks(catalog["weapons"])
    stratagems_ll = batch_langlinks(catalog["stratagems"])

    print("Syncing warbonds, passives, boosters, armors from helldivers.wiki.gg/zh...")
    warbonds = sync_warbonds(catalog)
    passives = sync_passives(catalog)
    boosters, booster_hits = sync_boosters(catalog, aliases_data.get("boosters_fallback", {}))
    armors, armor_hits = sync_armors(catalog, aliases_data.get("armors_fallback", {}))

    weapons = {
        w["id"]: {
            "name": weapons_ll.get(w["id"], w["name"]),
            "aliases": aliases_data.get("weapons", {}).get(w["id"], []),
        }
        for w in catalog["weapons"]
    }
    stratagems = {
        s["id"]: {
            "name": stratagems_ll.get(s["id"], s["name"]),
            "aliases": aliases_data.get("stratagems", {}).get(s["id"], []),
        }
        for s in catalog["stratagems"]
    }
    traits = {
        t["id"]: aliases_data.get("traits", {}).get(t["id"], {"name": t["name"]})
        for t in catalog["traits"]
    }

    zh = {
        "warbonds": warbonds,
        "passives": passives,
        "boosters": boosters,
        "traits": traits,
        "weapons": weapons,
        "stratagems": stratagems,
        "armors": armors,
    }
    OUT_PATH.write_text(json.dumps(zh, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"Wrote {OUT_PATH.relative_to(ROOT)}: "
        f"warbonds={len(warbonds)}, passives={len(passives)}, "
        f"boosters={booster_hits}/{len(boosters)} wiki, "
        f"armors={armor_hits}/{len(armors)} wiki, "
        f"weapons={len(weapons_ll)}/{len(weapons)} wiki, "
        f"stratagems={len(stratagems_ll)}/{len(stratagems)} wiki"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

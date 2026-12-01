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

from combat_sim import simulate_stratagem_all_fronts, simulate_weapon_all_fronts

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
    "anti_tank_vi": 9,
    "anti_tank_vii": 10,
    "anti_tank_viii": 11,
}

ROMAN_TO_NUM = {
    "i": "i",
    "ii": "ii",
    "iii": "iii",
    "iv": "iv",
    "v": "v",
    "vi": "vi",
    "vii": "vii",
    "viii": "viii",
    "1": "i",
    "2": "ii",
    "3": "iii",
    "4": "iv",
    "5": "v",
    "6": "vi",
    "7": "vii",
    "8": "viii",
}

NON_COMBAT_UTILITY_IDS = {
    "g-23-stun",
    "g-109-urchin",
    "g-3-smoke",
    "g-89-smokescreen",
    "eagle-smoke-strike",
    "orbital-smoke-strike",
    "orbital-ems-strike",
    "a-m-23-ems-mortar-sentry",
}

NON_AT_CHAFF_OR_GAS_IDS = {
    "g-4-gas",
    "g-31-arc",
    "g-142-pyrotech",
    "p-35-re-educator",
    "eagle-cluster-bomb",
    "eagle-napalm-airstrike",
    "eagle-gas-airstrike",
    "orbital-airburst-strike",
    "orbital-napalm-barrage",
    "orbital-gas-strike",
    "a-gm-17-gas-mortar-sentry",
    "md-8-gas-mines",
    "ax-tx-13-dog-breath",
    "tx-41-sterilizer",
    "arc-3-arc-thrower",
    "ax-arc-3-k-9",
}

NO_NEST_DEMO_IDS = {
    "eagle-cluster-bomb",
    "orbital-airburst-strike",
    "rs-422-railgun",
    "arc-3-arc-thrower",
    "ax-arc-3-k-9",
    "md-6-anti-personnel-minefield",
    "md-i4-incendiary-mines",
    "md-17-anti-tank-mines",
    "md-8-gas-mines",
    "p-40-k-bolt-pistol",
}

MEME_ZERO_COMBAT_IDS = {
    "orbital-confetti",
    "eagle-fly-by",
    "cqc-1-one-true-flag",
}

MINEFIELD_IDS = {
    "md-6-anti-personnel-minefield",
    "md-i4-incendiary-mines",
    "md-17-anti-tank-mines",
    "md-8-gas-mines",
    "p-40-k-bolt-pistol",
}


def clamp(val: float, lo: float = 0.0, hi: float = 10.0) -> float:
    return round(max(lo, min(hi, val)), 1)


def parse_pen_label(label: str | None) -> str | None:
    if not label:
        return None
    s = label.strip().lower()
    if "unarmored" in s:
        return "unarmored"
    for prefix in ("anti-tank ", "anti_tank_", "tank "):
        if prefix in s:
            tail = s.split(prefix, 1)[1].strip().split()[0].strip("()/,")
            roman = ROMAN_TO_NUM.get(tail)
            if roman:
                return f"anti_tank_{roman}"
            return "anti_tank_i"
    if "anti-tank" in s or "anti_tank" in s:
        return "anti_tank_i"
    if "heavy" in s:
        return "heavy"
    if "medium" in s:
        return "medium"
    if "light" in s:
        return "light"
    return None


def attack_penetration(item: dict, atk: dict) -> str | None:
    direct = (atk.get("penetration") or {}).get("direct")
    if direct and direct in PEN_ORDER:
        return direct
    stats_raw = item.get("statsRaw") or {}
    atk_name = (atk.get("name") or "").strip()
    if atk_name:
        exact_key = f"{atk_name} › Penetration › Inner AP"
        if exact_key in stats_raw:
            parsed = parse_pen_label(str(stats_raw[exact_key]))
            if parsed:
                return parsed
        atk_lower = atk_name.lower()
        for k, v in stats_raw.items():
            kl = k.lower()
            if kl.endswith("› penetration › inner ap") and kl.startswith(atk_lower):
                parsed = parse_pen_label(str(v))
                if parsed:
                    return parsed
    ap_str = str(stats_raw.get("Armor Penetration") or stats_raw.get("Penetration") or "")
    if ap_str:
        is_explosion = atk.get("kind") == "explosion" or (
            ((atk.get("damage") or {}).get("type") or "").lower() == "explosion"
        )
        if "/" in ap_str:
            if is_explosion:
                for part in ap_str.split("/"):
                    if "explosion" in part.lower():
                        parsed = parse_pen_label(part)
                        if parsed:
                            return parsed
        else:
            parsed = parse_pen_label(ap_str)
            if parsed:
                return parsed
    return None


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


def _is_meaningful_attack(item: dict, atk: dict) -> bool:
    if atk.get("kind") == "status":
        return False
    atk_name = str(atk.get("name") or "").lower()
    if "backblast" in atk_name or "overcharge" in atk_name:
        return False
    if item.get("id") == "rs-422-railgun" and atk.get("kind") == "explosion":
        return False
    dmg = atk.get("damage") or {}
    std = dmg.get("standard") or 0
    dur = dmg.get("durable") or 0
    return (isinstance(std, (int, float)) and std >= 50) or (
        isinstance(dur, (int, float)) and dur >= 50
    )


def detect_penetration(item: dict) -> str:
    best = "light"
    best_rank = 0
    for atk in item.get("attacks") or []:
        if not _is_meaningful_attack(item, atk):
            continue
        pen = attack_penetration(item, atk)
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
    if "beam" not in traits and (
        "incendiary" in traits
        or "fire" in traits
        or "fire" in atk_types
        or "flame" in text
        or "napalm" in text
        or "thermite" in text
    ):
        elements.append("fire")
    if "caustic" in traits or "gas" in traits or "gas" in atk_types or "sterilizer" in text:
        elements.append("gas")
    if "arc" in traits or "arc" in atk_types or "tesla" in text:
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


def compute_demolition_metrics(item: dict, pen: str) -> dict:
    traits = set(item.get("traitIds") or [])
    demo_force = max_demolition(item)
    has_explosive_20_demo = False
    has_any_explosion_attack = False
    ap5_explosive_damage = 0

    for atk in item.get("attacks") or []:
        if atk.get("kind") == "status":
            continue
        atk_name = str(atk.get("name") or "").lower()
        if "backblast" in atk_name or "overcharge" in atk_name:
            continue
        if item.get("id") == "rs-422-railgun" and atk.get("kind") == "explosion":
            continue
        dmg = atk.get("damage") or {}
        dmg_type = str(dmg.get("type") or "").lower()
        is_explosion = atk.get("kind") == "explosion" or dmg_type == "explosion"
        atk_demo = (atk.get("forces") or {}).get("demolition") or 0
        if is_explosion:
            has_any_explosion_attack = True
            if isinstance(atk_demo, (int, float)) and atk_demo >= 20:
                has_explosive_20_demo = True
            if _is_meaningful_attack(item, atk):
                atk_pen = attack_penetration(item, atk)
                if atk_pen and PEN_ORDER.get(atk_pen, 0) >= PEN_ORDER["anti_tank_i"]:
                    std = dmg.get("standard") or 0
                    if isinstance(std, (int, float)) and int(std) > ap5_explosive_damage:
                        ap5_explosive_damage = int(std)

    if not has_any_explosion_attack and not has_explosive_20_demo and "explosive" in traits and demo_force >= 20:
        has_explosive_20_demo = True
    if item.get("id") in NO_NEST_DEMO_IDS:
        has_explosive_20_demo = False

    has_ap5_direct = PEN_ORDER.get(pen, 0) >= PEN_ORDER["anti_tank_i"]
    bypasses_jammer = item.get("id") == "b-100-portable-hellbomb"

    return {
        "maxDemolition": demo_force,
        "hasExplosive20Demo": has_explosive_20_demo,
        "hasAp5Direct": has_ap5_direct,
        "ap5ExplosiveDamage": ap5_explosive_damage,
        "bypassesJammer": bypasses_jammer,
    }


def _attack_stats(item: dict) -> tuple[float, float, float, float]:
    max_std = 0.0
    max_radius = 0.0
    max_stagger = 0.0
    has_aoe_explosion = False
    for atk in item.get("attacks") or []:
        if not _is_meaningful_attack(item, atk):
            continue
        dmg = atk.get("damage") or {}
        std = dmg.get("standard") or 0
        if isinstance(std, (int, float)):
            max_std = max(max_std, float(std))
        area = atk.get("area") or {}
        outer = area.get("outerRadiusM") or 0
        if isinstance(outer, (int, float)):
            max_radius = max(max_radius, float(outer))
            if outer >= 2.0 and (atk.get("kind") == "explosion" or str(dmg.get("type") or "").lower() == "explosion"):
                has_aoe_explosion = True
        stagger = (atk.get("forces") or {}).get("stagger") or 0
        if isinstance(stagger, (int, float)):
            max_stagger = max(max_stagger, float(stagger))
    return max_std, max_radius, max_stagger, 1.0 if has_aoe_explosion else 0.0


def compute_weapon_radar_and_chaos(item: dict, pen: str, demo: dict, elements: list[str]) -> tuple[dict, float]:
    cat = item.get("category") or "primary"
    traits = set(item.get("traitIds") or [])
    firearm = item.get("firearm") or {}
    throwable = item.get("throwable") or {}
    pen_rank = PEN_ORDER.get(pen, 1)
    max_std, max_radius, max_stagger, has_aoe = _attack_stats(item)

    dps_list = firearm.get("dps") or []
    dps = max((float(x) for x in dps_list if isinstance(x, (int, float))), default=0.0)
    cap = float(firearm.get("capacity") or throwable.get("capacity") or 1)
    spare = float(firearm.get("spareMagazines") or 0)
    ergo = float(firearm.get("ergonomics") or 55.0)
    reload_s = float(firearm.get("reloadTimeS") or 2.5)
    reload_kind = firearm.get("reloadKind") or "magazine"

    # 1. crowdClear
    if cat == "throwable":
        if "stun" in traits or "smoke" in item.get("id", "") or "knife" in item.get("id", "") or "thermite" in item.get("id", ""):
            cc = 1.2
        elif has_aoe:
            cc = min(6.5, 3.0 + min(2.5, max_radius * 0.35) + (0.8 if ("fire" in elements or "gas" in elements) else 0.0))
        else:
            cc = 1.5
    else:
        cc = 1.2 + min(4.2, dps / 280.0)
        if pen_rank == PEN_ORDER["medium"]:
            cc += 0.9
        elif pen_rank >= PEN_ORDER["heavy"]:
            cc += 1.3
        if has_aoe:
            cc += min(2.2, max_radius * 0.35)
        if "fire" in elements or "arc" in elements or "gas" in elements:
            cc += 1.2
        if cat == "primary" and 0 < dps < 450 and not has_aoe and pen_rank <= PEN_ORDER["light"]:
            cc = min(cc, 3.8)
        if cat == "secondary":
            cc *= 0.52
            if "melee" in traits:
                cc = min(cc, 3.2)
            if "stimulative" in traits:
                cc = 0.5

    # 2. antiTank
    if pen_rank >= PEN_ORDER["anti_tank_i"]:
        at = 7.5 + min(2.5, (pen_rank - PEN_ORDER["anti_tank_i"]) * 0.8 + max_std / 2000.0)
    elif pen_rank == PEN_ORDER["heavy"]:
        at = 4.5 + min(1.5, max_std / 450.0) if cat != "throwable" else 3.2
    elif pen_rank == PEN_ORDER["medium"]:
        at = 1.8 + min(1.5, dps / 900.0) if cat != "throwable" else 1.5
    else:
        at = 0.5 + min(1.0, dps / 1100.0) if cat != "throwable" else 0.5

    # 3. demolition
    dm_val = demo["maxDemolition"]
    if dm_val >= 40:
        dm = 8.0 if cat != "throwable" else 7.5
    elif demo["hasExplosive20Demo"]:
        dm = 7.0 if cat != "throwable" else 6.0
    elif demo["hasAp5Direct"]:
        dm = 4.5
    else:
        dm = 1.0 if cat != "throwable" else 0.8

    # 4. control
    ctrl = 1.5 + min(2.5, max_stagger / 16.0)
    if "stun" in traits:
        ctrl += 3.5
    if "gas" in elements:
        ctrl += 3.5
    if "arc" in elements:
        ctrl += 2.2
    if "stimulative" in traits:
        ctrl += 5.0
    if "smoke" in item.get("id", ""):
        ctrl += 4.0

    # 5. sustain
    if cat == "throwable":
        sus = 2.0 + min(3.5, cap * 0.65)
    elif cat == "secondary":
        if "heat" in traits:
            sus = 7.5
        elif cap <= 2 and spare <= 2:
            sus = 1.5
        elif "melee" in traits:
            sus = 5.0
        else:
            sus = 2.0 + min(3.0, spare * 0.35) + min(1.0, cap / 20.0)
    else:
        if "heat" in traits:
            sus = 7.8
        elif reload_kind == "rounds":
            sus = 2.2 + min(3.0, spare / 25.0) + max(0.0, (2.2 - reload_s) * 0.5)
        else:
            sus = 2.0 + min(3.2, spare * 0.35) + min(1.5, cap / 35.0) - max(0.0, (reload_s - 2.2) * 0.65)

    # 6. selfDefense
    if cat == "throwable":
        mob = 4.5
    elif cat == "secondary":
        mob = 3.5 + min(2.5, ergo / 30.0)
    else:
        mob = 2.5 + min(3.0, ergo / 25.0)
        if "one-handed" in traits:
            mob += 1.4
        if "suppressed" in traits:
            mob += 0.5
        if has_aoe and max_radius >= 5.0:
            mob -= 1.0

    # chaos (inner lethal radius dominates because prone reduces outer blast damage by 90%)
    max_inner = max(
        ((a.get("area") or {}).get("innerRadiusM") or 0)
        for a in (item.get("attacks") or [{}])
    )
    eff_radius = max_inner + max(0.0, max_radius - max_inner) * 0.25
    chaos = 0.0
    if "arc" in elements:
        chaos = 7.0
    elif "fire" in elements:
        chaos = 2.4
    elif "gas" in elements:
        chaos = 2.3
    elif has_aoe and max_inner >= 4.0:
        chaos = min(3.8, 2.2 + (eff_radius - 4.0) * 0.4)
    elif has_aoe and max_radius >= 5.0:
        chaos = 1.5
    if "stun" in traits or "smoke" in item.get("id", ""):
        chaos = min(chaos, 1.0)

    radar = {
        "crowdClear": clamp(cc),
        "antiTank": clamp(at),
        "demolition": clamp(dm),
        "control": clamp(ctrl),
        "sustain": clamp(sus),
        "selfDefense": clamp(mob),
    }
    return radar, clamp(chaos)


def compute_stratagem_radar_and_chaos(item: dict, pen: str, demo: dict, elements: list[str]) -> tuple[dict, float]:
    item_id = item.get("id") or ""
    if item_id in MEME_ZERO_COMBAT_IDS:
        return (
            {
                "crowdClear": 0.5,
                "antiTank": 0.5,
                "demolition": 0.5,
                "control": 0.5,
                "sustain": 3.0,
                "selfDefense": 3.0,
            },
            0.0,
        )
    if item_id == "fx-12-shield-generator-relay":
        return (
            {
                "crowdClear": 0.5,
                "antiTank": 0.5,
                "demolition": 0.5,
                "control": 8.5,
                "sustain": 6.0,
                "selfDefense": 3.0,
            },
            0.0,
        )

    kind = item.get("kind") or ""
    permit = item.get("permitType") or ""
    traits = set(item.get("traitIds") or [])
    pen_rank = PEN_ORDER.get(pen, 1)
    max_std, max_radius, max_stagger, has_aoe = _attack_stats(item)
    cd = float(item.get("cooldownS") or 120.0)
    uses = item.get("uses")
    text = f"{item_id} {item.get('name', '')}".lower()

    # 1. crowdClear
    if kind in ("eagle", "orbital"):
        if item_id in ("orbital-precision-strike", "orbital-railcannon-strike"):
            cc = 2.0
        elif "smoke" in text or "ems" in text:
            cc = 0.5
        else:
            cc = 4.5 + min(3.2, max_radius * 0.22)
            if "fire" in elements or "gas" in elements or "cluster" in text or "airburst" in text or "gatling" in text:
                cc += 1.8
    elif kind == "sentry":
        cc = 6.2 if "anti-personnel" in traits or "gatling" in text or "machine-gun" in text or "flame" in text or "tesla" in text else 4.2
        if "ems" in text:
            cc = 0.5
    elif kind == "support_weapon":
        if item_id == "tx-41-sterilizer":
            cc = 2.0
        elif "flam" in item_id or "cremator" in item_id or "airburst" in item_id or "gl-21" in item_id:
            cc = 8.0
        elif "mg-" in item_id or "stalwart" in item_id or "maxigun" in item_id:
            cc = 7.5
        elif pen_rank >= PEN_ORDER["anti_tank_i"] and not has_aoe:
            cc = 2.2
        else:
            cc = 4.5
    elif kind == "backpack":
        cc = 6.0 if "guard-dog" in text or "rover" in text or "hot-dog" in text or "k-9" in text else 1.0
        if "hellbomb" in text:
            cc = 8.0
    elif kind in ("emplacement", "vehicle"):
        cc = 6.0
    else:
        cc = 2.5

    # 2. antiTank
    if "flam" in item_id or "cremator" in item_id:
        at = 4.8
    elif pen_rank >= PEN_ORDER["anti_tank_i"]:
        at = 7.2 + min(2.8, (pen_rank - PEN_ORDER["anti_tank_i"]) * 0.7 + max_std / 3000.0)
    elif pen_rank == PEN_ORDER["heavy"]:
        at = 5.0 + min(1.5, max_std / 600.0)
    elif pen_rank == PEN_ORDER["medium"]:
        at = 2.5
    else:
        at = 0.8
    if "smoke" in text or "ems" in text:
        at = 0.5

    # 3. demolition
    if item_id in MINEFIELD_IDS:
        dm = 1.0
    elif item_id == "orbital-railcannon-strike":
        dm = 3.5
    else:
        dm_val = demo["maxDemolition"]
        if dm_val >= 50:
            dm = 9.0 + min(1.0, (dm_val - 50) / 10.0)
        elif dm_val >= 40:
            dm = 8.2
        elif demo["hasExplosive20Demo"]:
            dm = 7.0
        elif demo["hasAp5Direct"]:
            dm = 5.2
        else:
            dm = 1.0

    # 4. control
    ctrl = 2.0 + min(3.0, max_stagger / 20.0)
    if "stun" in traits or "ems" in text:
        ctrl += 5.5
    if "gas" in elements:
        ctrl += 4.5
    if "smoke" in text or "shield" in text:
        ctrl += 5.5
    if kind == "sentry":
        ctrl += 2.2

    # 5. sustain
    if uses is not None and str(uses).isdigit() and int(uses) <= 3 and kind != "eagle":
        sus = 3.5
    elif kind == "eagle":
        sus = 7.5
    elif "heat" in traits or kind == "backpack":
        sus = 8.0
    elif cd <= 90:
        sus = 7.5
    elif cd <= 180:
        sus = 6.0
    else:
        sus = 4.5

    # 6. selfDefense
    if "jump" in text or "hover" in text or "warp" in text or "frv" in text:
        mob = 9.2
    elif item_id.startswith("exo-"):
        mob = 3.5
    elif item_id in MINEFIELD_IDS or kind == "emplacement":
        mob = 2.5
    elif kind == "eagle":
        mob = 7.5
    elif "stationary-reload" in traits:
        mob = 3.5
    elif permit == "offensive" and cd <= 100:
        mob = 6.8
    else:
        mob = 5.2

    # chaos (inner lethal radius dominates)
    max_inner = max(
        ((a.get("area") or {}).get("innerRadiusM") or 0)
        for a in (item.get("attacks") or [{}])
    )
    chaos = 0.0
    if "arc" in elements:
        chaos = 10.0 if "k-9" in text else (8.8 if "tesla" in text else 7.5)
    elif "airburst" in text and "rocket" in text:
        chaos = 9.2
    elif "380" in text:
        chaos = 7.0
    elif "hellbomb" in text:
        chaos = 6.0
    elif "gatling-sentry" in text:
        chaos = 7.0
    elif "machine-gun-sentry" in text:
        chaos = 5.0
    elif "cluster" in text:
        chaos = 5.0
    elif "mortar" in text and "gas" not in elements and "ems" not in text:
        chaos = 4.5
    elif "mine" in text and item.get("kind") == "emplacement":
        chaos = 3.5 if "anti-tank" in text else (2.6 if "gas" in elements else 7.8)
    elif item.get("kind") == "orbital" and ("barrage" in text or "airburst" in text):
        chaos = 3.2
    elif "gas" in elements:
        chaos = 2.4
    elif "fire" in elements:
        chaos = 2.6
    elif has_aoe and max_inner >= 8.0:
        chaos = 3.8
    elif has_aoe and max_radius >= 10.0:
        chaos = 2.5
    if "stun" in traits or "ems" in text or "smoke" in text or "shield" in text:
        chaos = min(chaos, 1.0)

    radar = {
        "crowdClear": clamp(cc),
        "antiTank": clamp(at),
        "demolition": clamp(dm),
        "control": clamp(ctrl),
        "sustain": clamp(sus),
        "selfDefense": clamp(mob),
    }
    return radar, clamp(chaos)


def compute_weapon_capabilities(item: dict) -> dict:
    item_id = item.get("id") or ""
    pen = detect_penetration(item)
    traits = set(item.get("traitIds") or [])
    elements = detect_elements(item)
    demo = compute_demolition_metrics(item, pen)

    anti_tank = demo["hasAp5Direct"] or "anti-tank" in traits
    heavy_pen = anti_tank or pen == "heavy" or "heavy-armor-penetrating" in traits
    demolition = (
        demo["hasExplosive20Demo"]
        or demo["maxDemolition"] >= 40
        or (item.get("category") == "throwable" and "explosive" in traits)
    )

    if item_id in NON_COMBAT_UTILITY_IDS:
        anti_tank = False
        heavy_pen = False
        demolition = False
        demo["hasAp5Direct"] = False
        demo["hasExplosive20Demo"] = False
        demo["maxDemolition"] = 0
        demo["ap5ExplosiveDamage"] = 0
    elif item_id in NON_AT_CHAFF_OR_GAS_IDS:
        anti_tank = False
        demo["hasAp5Direct"] = False
        demo["ap5ExplosiveDamage"] = 0

    if item_id in NO_NEST_DEMO_IDS:
        demo["hasExplosive20Demo"] = False
        demo["maxDemolition"] = min(demo["maxDemolition"], 10)
        demolition = False

    radar_by_front, benchmarks_by_front, chaos = simulate_weapon_all_fronts(
        item, attack_penetration, demo, elements
    )
    if item_id in NON_COMBAT_UTILITY_IDS:
        for f in radar_by_front:
            radar_by_front[f]["antiTank"] = 0.5
            radar_by_front[f]["demolition"] = 0.5
    elif item_id in NON_AT_CHAFF_OR_GAS_IDS:
        for f in radar_by_front:
            radar_by_front[f]["antiTank"] = min(radar_by_front[f]["antiTank"], 3.5)

    max_cc = max(r["crowdClear"] for r in radar_by_front.values())
    max_ctrl = max(r["control"] for r in radar_by_front.values())
    crowd_control = (
        max_cc >= 5.5
        or max_ctrl >= 5.5
        or "stun" in traits
        or "incendiary" in traits
        or "caustic" in traits
    )
    return {
        "maxPenetration": pen,
        "maxDemolition": demo["maxDemolition"],
        "hasExplosive20Demo": demo["hasExplosive20Demo"],
        "hasAp5Direct": demo["hasAp5Direct"],
        "ap5ExplosiveDamage": demo["ap5ExplosiveDamage"],
        "bypassesJammer": demo["bypassesJammer"],
        "antiTank": anti_tank,
        "heavyPen": heavy_pen,
        "demolition": demolition,
        "crowdControl": crowd_control,
        "elements": elements,
        "baseRadarByFront": radar_by_front,
        "simBenchmarksByFront": benchmarks_by_front,
        "baseChaos": chaos,
    }


def compute_stratagem_capabilities(item: dict) -> dict:
    item_id = item.get("id") or ""
    pen = detect_penetration(item)
    traits = set(item.get("traitIds") or [])
    elements = detect_elements(item)
    demo = compute_demolition_metrics(item, pen)

    kind = item.get("kind") or ""
    permit = item.get("permitType") or ""
    uses_backpack = "backpack" in traits or kind == "backpack"
    is_exosuit = item_id.startswith("exo-") or "exosuit" in item.get("name", "").lower()
    is_vehicle = kind == "vehicle"
    anti_tank = (
        demo["hasAp5Direct"]
        or "anti-tank" in traits
        or (permit == "offensive" and demo["maxDemolition"] >= 40)
    )
    heavy_pen = anti_tank or pen == "heavy" or "heavy-armor-penetrating" in traits
    demolition = demo["hasExplosive20Demo"] or demo["maxDemolition"] >= 40 or demo["hasAp5Direct"]

    if item_id in NON_COMBAT_UTILITY_IDS:
        anti_tank = False
        heavy_pen = False
        demolition = False
        demo["hasAp5Direct"] = False
        demo["hasExplosive20Demo"] = False
        demo["maxDemolition"] = 0
        demo["ap5ExplosiveDamage"] = 0
    elif item_id in NON_AT_CHAFF_OR_GAS_IDS:
        anti_tank = False
        demo["hasAp5Direct"] = False
        demo["ap5ExplosiveDamage"] = 0

    if item_id in NO_NEST_DEMO_IDS:
        demo["hasExplosive20Demo"] = False
        demo["maxDemolition"] = min(demo["maxDemolition"], 10)
        demolition = demo["hasAp5Direct"]

    radar_by_front, benchmarks_by_front, chaos = simulate_stratagem_all_fronts(
        item, attack_penetration, demo, elements
    )
    if item_id in NON_COMBAT_UTILITY_IDS:
        for f in radar_by_front:
            radar_by_front[f]["antiTank"] = 0.5
            radar_by_front[f]["demolition"] = 0.5
    elif item_id in NON_AT_CHAFF_OR_GAS_IDS:
        for f in radar_by_front:
            radar_by_front[f]["antiTank"] = min(radar_by_front[f]["antiTank"], 3.5)

    max_cc = max(r["crowdClear"] for r in radar_by_front.values())
    max_ctrl = max(r["control"] for r in radar_by_front.values())
    crowd_control = (
        max_cc >= 5.5
        or max_ctrl >= 5.5
        or "stun" in traits
        or "incendiary" in traits
        or "caustic" in traits
        or "anti-personnel" in traits
    )
    return {
        "maxPenetration": pen,
        "maxDemolition": demo["maxDemolition"],
        "hasExplosive20Demo": demo["hasExplosive20Demo"],
        "hasAp5Direct": demo["hasAp5Direct"],
        "ap5ExplosiveDamage": demo["ap5ExplosiveDamage"],
        "bypassesJammer": demo["bypassesJammer"],
        "usesBackpack": uses_backpack,
        "isExosuit": is_exosuit,
        "isVehicle": is_vehicle,
        "antiTank": anti_tank,
        "heavyPen": heavy_pen,
        "demolition": demolition,
        "crowdControl": crowd_control,
        "elements": elements,
        "baseRadarByFront": radar_by_front,
        "simBenchmarksByFront": benchmarks_by_front,
        "baseChaos": chaos,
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

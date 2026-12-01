#!/usr/bin/env python3
"""
Physics-based Helldivers 2 Three-Front Combat TTK & Swarm Simulator.
Uses real Wiki API ballistics (standard/durable damage, AP, pellets, drag,
velocity, charge-up, ergonomics, spread, recoil, AoE radius, DoT, reload)
to evaluate every weapon and stratagem across Terminids, Automatons, and Illuminate.
"""

from __future__ import annotations

import math
import re
from typing import Any

AP_NUM = {
    "unarmored": 0,
    "very_light": 1,
    "light": 2,
    "medium": 3,
    "heavy": 4,
    "anti_tank_i": 5,
    "anti_tank_ii": 6,
    "anti_tank_iii": 7,
    "anti_tank_iv": 8,
    "anti_tank_v": 9,
    "anti_tank_vi": 10,
    "anti_tank_vii": 11,
    "anti_tank_viii": 12,
}

FRONTS = ("terminids", "automatons", "illuminate")

# Enemy roster per front: each enemy has multiple realistic kill paths.
# path: (hp, av, durable_pct, hit_diff, dist_m, is_weakspot, cluster_mult, is_shielded)
FRONT_ENEMIES: dict[str, list[dict[str, Any]]] = {
    "terminids": [
        {
            "id": "scavenger",
            "zh": "食腐虫",
            "en": "Scavenger",
            "role": "chaff",
            "weight": 1.0,
            "paths": [
                {"hp": 90, "av": 0, "dur": 0.0, "diff": 0.18, "dist": 10.0, "cluster": 1.45, "note_zh": "虫群", "note_en": "Swarm"},
            ],
        },
        {
            "id": "hunter",
            "zh": "猎手",
            "en": "Hunter",
            "role": "chaff",
            "weight": 1.3,
            "paths": [
                {"hp": 160, "av": 0, "dur": 0.0, "diff": 0.28, "dist": 12.0, "cluster": 1.35, "note_zh": "躯干", "note_en": "Body"},
            ],
        },
        {
            "id": "warrior",
            "zh": "武斗虫",
            "en": "Warrior",
            "role": "chaff",
            "weight": 1.5,
            "paths": [
                {"hp": 150, "av": 1, "dur": 0.0, "diff": 0.35, "dist": 14.0, "cluster": 1.25, "is_weakspot": True, "note_zh": "头部", "note_en": "Head"},
                {"hp": 325, "av": 1, "dur": 0.0, "diff": 0.15, "dist": 14.0, "cluster": 1.25, "note_zh": "躯干", "note_en": "Body"},
            ],
        },
        {
            "id": "hive_guard",
            "zh": "虫巢卫士",
            "en": "Hive Guard",
            "role": "medium",
            "weight": 1.0,
            "paths": [
                {"hp": 250, "av": 3, "dur": 0.0, "diff": 0.25, "dist": 16.0, "cluster": 1.15, "note_zh": "正面中甲", "note_en": "Front"},
                {"hp": 500, "av": 2, "dur": 0.0, "diff": 0.55, "dist": 16.0, "cluster": 1.15, "note_zh": "绕侧软肋", "note_en": "Flank"},
            ],
        },
        {
            "id": "alpha_commander",
            "zh": "阿尔法指挥官",
            "en": "Alpha Commander",
            "role": "medium",
            "weight": 1.1,
            "paths": [
                {"hp": 250, "av": 1, "dur": 0.70, "diff": 0.38, "dist": 18.0, "cluster": 1.1, "note_zh": "爆头(高耐久)", "note_en": "Head"},
            ],
        },
        {
            "id": "bile_spewer",
            "zh": "喷酸虫",
            "en": "Bile Spewer",
            "role": "medium",
            "weight": 1.0,
            "paths": [
                {"hp": 300, "av": 3, "dur": 0.0, "diff": 0.42, "dist": 20.0, "cluster": 1.1, "note_zh": "头部", "note_en": "Head"},
                {"hp": 750, "av": 2, "dur": 0.90, "diff": 0.20, "dist": 20.0, "cluster": 1.2, "note_zh": "腹部(90%耐久)", "note_en": "Sac"},
            ],
        },
        {
            "id": "charger",
            "zh": "冲锋虫",
            "en": "Charger",
            "role": "heavy",
            "weight": 1.4,
            "paths": [
                {"hp": 1500, "av": 4, "dur": 1.0, "diff": 0.32, "dist": 22.0, "cluster": 1.0, "is_weakspot": True, "note_zh": "额头", "note_en": "Head"},
                {"hp": 950, "av": 0, "dur": 0.80, "diff": 0.62, "dist": 18.0, "cluster": 1.0, "flank_delay_s": 3.5, "heavy_credit": 0.35, "note_zh": "绕后臀部", "note_en": "Butt"},
            ],
        },
        {
            "id": "bile_titan",
            "zh": "毒液泰坦",
            "en": "Bile Titan",
            "role": "heavy",
            "weight": 1.2,
            "paths": [
                {"hp": 1500, "av": 4, "dur": 1.0, "diff": 0.42, "dist": 32.0, "cluster": 1.0, "is_weakspot": True, "note_zh": "额头", "note_en": "Head"},
            ],
        },
        {
            "id": "impaler",
            "zh": "穿刺虫",
            "en": "Impaler",
            "role": "heavy",
            "weight": 0.9,
            "paths": [
                {"hp": 1700, "av": 0, "dur": 0.75, "diff": 0.35, "dist": 25.0, "cluster": 1.0, "flank_delay_s": 2.0, "heavy_credit": 0.45, "note_zh": "触须额头", "note_en": "Forehead"},
            ],
        },
    ],
    "automatons": [
        {
            "id": "trooper",
            "zh": "轻步兵",
            "en": "Trooper",
            "role": "chaff",
            "weight": 1.1,
            "paths": [
                {"hp": 125, "av": 0, "dur": 0.0, "diff": 0.30, "dist": 35.0, "cluster": 1.15, "note_zh": "躯干", "note_en": "Body"},
            ],
        },
        {
            "id": "berserker",
            "zh": "狂战士",
            "en": "Berserker",
            "role": "chaff",
            "weight": 1.1,
            "paths": [
                {"hp": 110, "av": 1, "dur": 0.0, "diff": 0.58, "dist": 18.0, "cluster": 1.15, "note_zh": "爆头", "note_en": "Head"},
                {"hp": 750, "av": 0, "dur": 0.0, "diff": 0.18, "dist": 18.0, "cluster": 1.15, "note_zh": "腰腹", "note_en": "Waist"},
            ],
        },
        {
            "id": "devastator",
            "zh": "毁灭者",
            "en": "Devastator",
            "role": "medium",
            "weight": 1.6,
            "paths": [
                {"hp": 110, "av": 1, "dur": 0.0, "diff": 0.80, "dist": 38.0, "cluster": 1.05, "is_weakspot": True, "note_zh": "爆头", "note_en": "Head"},
                {"hp": 425, "av": 3, "dur": 0.0, "diff": 0.25, "dist": 38.0, "cluster": 1.10, "note_zh": "胸甲", "note_en": "Chest"},
            ],
        },
        {
            "id": "strider",
            "zh": "装甲步行机",
            "en": "Reinforced Strider",
            "role": "medium",
            "weight": 1.3,
            "paths": [
                {"hp": 400, "av": 3, "dur": 0.40, "diff": 0.32, "dist": 38.0, "cluster": 1.05, "note_zh": "裆部中甲", "note_en": "Pelvis"},
                {"hp": 100, "av": 2, "dur": 0.0, "diff": 0.88, "dist": 38.0, "cluster": 1.05, "is_weakspot": True, "note_zh": "侧挂导弹", "note_en": "Rocket"},
            ],
        },
        {
            "id": "hulk",
            "zh": "无畏机甲",
            "en": "Hulk",
            "role": "heavy",
            "weight": 1.4,
            "paths": [
                {"hp": 250, "av": 4, "dur": 0.25, "diff": 0.76, "dist": 35.0, "cluster": 1.0, "is_weakspot": True, "note_zh": "红眼弱点", "note_en": "Eye"},
                {"hp": 1800, "av": 4, "dur": 0.60, "diff": 0.22, "dist": 35.0, "cluster": 1.0, "note_zh": "正面躯干", "note_en": "Torso"},
            ],
        },
        {
            "id": "gunship",
            "zh": "武装艇",
            "en": "Gunship",
            "role": "heavy",
            "weight": 1.1,
            "paths": [
                {"hp": 400, "av": 3, "dur": 0.85, "diff": 0.52, "dist": 55.0, "cluster": 1.0, "note_zh": "引擎", "note_en": "Engine"},
            ],
        },
        {
            "id": "tank",
            "zh": "坦克/漫步者",
            "en": "Tank / Strider",
            "role": "heavy",
            "weight": 1.0,
            "paths": [
                {"hp": 2100, "av": 5, "dur": 1.0, "diff": 0.25, "dist": 50.0, "cluster": 1.0, "note_zh": "重甲正面", "note_en": "Armor"},
            ],
        },
    ],
    "illuminate": [
        {
            "id": "voteless",
            "zh": "无票者",
            "en": "Voteless",
            "role": "chaff",
            "weight": 1.6,
            "paths": [
                {"hp": 130, "av": 0, "dur": 0.0, "diff": 0.25, "dist": 14.0, "cluster": 1.50, "note_zh": "尸潮躯干", "note_en": "Swarm"},
            ],
        },
        {
            "id": "overseer",
            "zh": "监督者",
            "en": "Overseer",
            "role": "medium",
            "weight": 1.4,
            "paths": [
                {"hp": 150, "av": 3, "dur": 0.0, "diff": 0.72, "dist": 24.0, "cluster": 1.1, "is_weakspot": True, "note_zh": "头部", "note_en": "Head"},
                {"hp": 600, "av": 2, "dur": 0.0, "diff": 0.22, "dist": 24.0, "cluster": 1.1, "note_zh": "躯干剥甲", "note_en": "Torso"},
            ],
        },
        {
            "id": "fleshmob",
            "zh": "肉球",
            "en": "Fleshmob",
            "role": "medium",
            "weight": 1.2,
            "paths": [
                {"hp": 6000, "av": 1, "dur": 0.25, "diff": 0.15, "dist": 18.0, "cluster": 1.15, "note_zh": "高血量肉盾", "note_en": "Bulk"},
            ],
        },
        {
            "id": "harvester",
            "zh": "收割者",
            "en": "Harvester",
            "role": "heavy",
            "weight": 1.4,
            "paths": [
                {"hp": 1000, "av": 3, "dur": 0.50, "diff": 0.55, "dist": 35.0, "cluster": 1.0, "note_zh": "腿部关节", "note_en": "Leg Joint"},
            ],
        },
        {
            "id": "stingray",
            "zh": "鳐鱼",
            "en": "Stingray",
            "role": "heavy",
            "weight": 1.0,
            "paths": [
                {"hp": 1000, "av": 3, "dur": 0.60, "diff": 0.58, "dist": 45.0, "cluster": 1.0, "note_zh": "俯冲战机", "note_en": "Strafing"},
            ],
        },
    ],
}


def clamp(val: float, lo: float = 0.0, hi: float = 10.0) -> float:
    return round(max(lo, min(hi, val)), 1)


def _armor_mult(ap: int, av: int) -> float:
    if ap < av:
        return 0.0
    if ap == av:
        return 0.65
    return 1.0


def _parse_pct(val: Any, default: float = 0.0) -> float:
    if val is None:
        return default
    m = re.search(r"(\d+(?:\.\d+)?)", str(val))
    return float(m.group(1)) if m else default


def _parse_pellets(item: dict, atk: dict) -> int:
    proj = atk.get("projectile") or {}
    if isinstance(proj.get("pellets"), (int, float)) and proj["pellets"] > 1:
        return int(proj["pellets"])
    sr = item.get("statsRaw") or {}
    name = (atk.get("name") or "").strip()
    val = sr.get(f"{name} › Projectile › Pellets")
    if val:
        m = re.search(r"(\d+)", str(val))
        if m:
            return max(1, int(m.group(1)))
    return 1


def _parse_drag(item: dict, atk: dict) -> float:
    proj = atk.get("projectile") or {}
    if isinstance(proj.get("dragFactorPct"), (int, float)):
        return float(proj["dragFactorPct"])
    sr = item.get("statsRaw") or {}
    name = (atk.get("name") or "").strip()
    val = sr.get(f"{name} › Projectile › Drag Coefficient")
    return _parse_pct(val, 30.0)


def _parse_charge_time(item: dict) -> float:
    sr = item.get("statsRaw") or {}
    best = 0.0
    for k, v in sr.items():
        if "› Charge › at (" in k:
            m = re.search(r"at \((\d+(?:\.\d+)?)\)s", k)
            if m:
                best = max(best, float(m.group(1)))
    if best == 0.0 and "chargeup" in (item.get("traitIds") or []):
        best = 1.0
    return best


def _extract_ballistics(item: dict, attack_pen_fn) -> dict[str, Any]:
    """Extract unified physical combat profile for a weapon or support weapon."""
    item_id = item.get("id") or ""
    traits = set(item.get("traitIds") or [])
    firearm = item.get("firearm") or {}
    sr = item.get("statsRaw") or {}

    rpm_list = firearm.get("fireRateRpm") or []
    rpm = max((float(x) for x in rpm_list if isinstance(x, (int, float))), default=0.0)
    if rpm == 0.0:
        rpm = _parse_pct(sr.get("Fire Rate"), 60.0)
        if rpm <= 0:
            rpm = 60.0

    cap = float(firearm.get("capacity") or _parse_pct(sr.get("Capacity"), 1.0))
    if "∞" in str(sr.get("Capacity") or ""):
        cap = 999.0
    spare = float(firearm.get("spareMagazines") or _parse_pct(sr.get("Spare Mags"), 0.0))
    reload_kind = firearm.get("reloadKind") or "magazine"
    reload_s = float(firearm.get("reloadTimeS") or _parse_pct(sr.get("Reload Time"), 2.5))
    ergo = float(firearm.get("ergonomics") or _parse_pct(sr.get("Ergonomics"), 55.0))
    recoil = float(firearm.get("recoil") or _parse_pct(sr.get("Recoil"), 15.0))

    spread_obj = firearm.get("spread") or {}
    spread = float(spread_obj.get("horizontal") or 4.0)
    if spread == 4.0:
        for k, v in sr.items():
            if k.endswith("› Spread"):
                m = re.search(r"(\d+(?:\.\d+)?)", str(v))
                if m:
                    spread = float(m.group(1))
                    break

    firing_modes = set(firearm.get("firingModes") or [])
    if firing_modes and "auto" not in firing_modes and "burst" not in firing_modes:
        rpm = min(rpm, 320.0)

    charge_s = _parse_charge_time(item)
    is_heat = "heat" in traits
    is_melee = "melee" in traits or item.get("subcategory") == "melee"
    is_arc = "arc" in traits
    is_spray = any((a.get("kind") == "spray") for a in (item.get("attacks") or []))
    is_beam = "beam" in traits

    # Effective fire rate accounting for mandatory charge-up
    eff_rpm = rpm
    if item_id == "las-99-quasar-cannon":
        charge_s = 3.0
        reload_s = 15.0
        cap = 1.0
        eff_rpm = 60.0
    elif item_id == "plas-101-purifier":
        # Charged mode: 1.0s charge -> ~55 RPM
        eff_rpm = 55.0
    elif is_arc and charge_s > 0:
        eff_rpm = 60.0 / max(1.0, charge_s)
    elif "chargeup" in traits and charge_s > 0:
        eff_rpm = min(rpm, 60.0 / max(0.6, charge_s))

    # Collect meaningful projectile/explosion/arc/spray/melee attacks
    direct_atks = []
    aoe_atks = []
    dot_dps = 0.0
    dot_ap = 0
    max_range = 120.0
    arc_chain = 1

    if is_melee:
        max_range = 3.0
    elif is_spray:
        max_range = 18.0
    elif is_arc:
        arc_range = 25.0
        for k, v in sr.items():
            if "Arc Range" in k:
                arc_range = _parse_pct(v, 35.0)
                break
        max_range = arc_range
        arc_chain = 2.6 if item_id == "arc-3-arc-thrower" else 2.0

    for atk in item.get("attacks") or []:
        kind = atk.get("kind") or ""
        name = str(atk.get("name") or "").lower()
        if "backblast" in name or "overcharge" in name:
            continue
        if item_id == "rs-422-railgun" and kind == "explosion":
            continue

        dmg = atk.get("damage") or {}
        std = float(dmg.get("standard") or 0.0)
        dur = float(dmg.get("durable") or 0.0)
        pen_str = attack_pen_fn(item, atk) or "light"
        ap = AP_NUM.get(pen_str, 2)

        if kind == "status":
            dmg_type = str(dmg.get("type") or "").lower()
            if dmg_type in ("fire", "gas") and std > 0:
                dot_dps = max(dot_dps, std)
                dot_ap = max(dot_ap, ap)
            continue

        if kind == "explosion":
            area = atk.get("area") or {}
            outer = float(area.get("outerRadiusM") or 0.0)
            if std > 0:
                aoe_atks.append({"std": std, "dur": dur, "ap": ap, "radius": outer})
            continue

        if std <= 0 and dur <= 0:
            continue

        pellets = _parse_pellets(item, atk)
        proj = atk.get("projectile") or {}
        vel = float(proj.get("initialVelocityMps") or 800.0)
        drag = _parse_drag(item, atk)
        push = float((atk.get("forces") or {}).get("push") or 10.0)

        # Spray / Beam DPS override from statsRaw if per-tick std is tiny (e.g. 2 Fire)
        if is_spray or is_beam:
            raw_dps = _parse_pct(sr.get("Standard Damage"), 0.0)
            if raw_dps > std * (eff_rpm / 60.0):
                std = raw_dps / 10.0
                dur = std * 0.5
                eff_rpm = 600.0

        direct_atks.append({
            "std": std * pellets,
            "dur": dur * pellets,
            "ap": ap,
            "pellets": pellets,
            "vel": vel,
            "drag": drag,
            "push": push,
        })

    return {
        "id": item_id,
        "rpm": eff_rpm,
        "cap": cap,
        "spare": spare,
        "reload_kind": reload_kind,
        "reload_s": reload_s,
        "ergo": ergo,
        "recoil": recoil,
        "spread": spread,
        "charge_s": charge_s,
        "is_heat": is_heat,
        "is_melee": is_melee,
        "is_arc": is_arc,
        "is_spray": is_spray,
        "is_expendable": "expendable" in traits,
        "cooldown_s": float(item.get("cooldownS") or 0.0),
        "max_range": max_range,
        "arc_chain": arc_chain,
        "direct_atks": direct_atks,
        "aoe_atks": aoe_atks,
        "dot_dps": dot_dps,
        "dot_ap": dot_ap,
    }


def _distance_falloff(vel: float, drag_pct: float, dist_m: float, is_beam: bool, is_arc: bool, is_spray: bool) -> float:
    if is_beam or is_arc:
        return 1.0
    if is_spray:
        return 1.0 if dist_m <= 18.0 else 0.0
    # Ballistic drag & velocity dropoff
    drag_coeff = drag_pct / 100.0
    eff_range = max(12.0, (vel / 18.0) / max(0.15, drag_coeff + 0.15))
    if dist_m <= eff_range * 0.5:
        return 1.0
    ratio = (dist_m - eff_range * 0.5) / max(10.0, eff_range)
    return max(0.18, 1.0 - ratio * 0.65)


def _weakspot_efficiency(b: dict[str, Any], hit_diff: float, dist_m: float) -> float:
    """Compute realistic hit/weakspot efficiency (0.08 - 1.0)."""
    if b["is_spray"] or b["is_arc"]:
        return max(0.12, 1.0 - hit_diff * 0.88)
    if b["is_melee"]:
        return max(0.25, 1.0 - hit_diff * 0.65)

    eff = 1.0 - hit_diff * 0.22
    if b["ergo"] < 50:
        eff -= hit_diff * (50 - b["ergo"]) / 105.0
    if b["spread"] >= 15.0 and dist_m >= 20.0 and hit_diff >= 0.50:
        eff *= max(0.10, 1.0 - min(0.88, (b["spread"] - 10.0) / 140.0 * (dist_m / 25.0)))
    elif b["spread"] > 5.0 and hit_diff >= 0.45:
        eff -= min(0.65, (b["spread"] - 4.0) / 70.0 * (dist_m / 25.0))
    max_push = max((a["push"] for a in b["direct_atks"]), default=10.0)
    if b["recoil"] > 18:
        eff -= hit_diff * max(0.0, b["recoil"] - 15) / 80.0
    if max_push >= 40:
        eff *= 0.52
    avg_vel = max((a["vel"] for a in b["direct_atks"]), default=800.0)
    if avg_vel < 300 and dist_m >= 25.0:
        eff -= hit_diff * 0.30
    if b["charge_s"] >= 0.8 and hit_diff >= 0.55:
        eff -= 0.15
    return max(0.08, min(1.0, eff))


def _simulate_enemy(b: dict[str, Any], enemy: dict[str, Any]) -> dict[str, Any]:
    """Simulate killing one enemy; return best path metrics."""
    best = None
    for path in enemy["paths"]:
        dist = path["dist"]
        if dist > b["max_range"]:
            continue

        av = path["av"]
        hp = path["hp"]
        dur_pct = path["dur"]
        hit_diff = path["diff"]
        eff = _weakspot_efficiency(b, hit_diff, dist)

        # Best direct attack
        best_direct_dmg = 0.0
        for a in b["direct_atks"]:
            am = _armor_mult(a["ap"], av)
            if am <= 0:
                continue
            falloff = _distance_falloff(a["vel"], a["drag"], dist, b["is_spray"] and False, b["is_arc"], b["is_spray"])
            raw = a["std"] * (1.0 - dur_pct) + a["dur"] * dur_pct
            best_direct_dmg = max(best_direct_dmg, raw * am * falloff)

        # Best AoE explosion attack (AoE ignores weakspot aim penalty)
        best_aoe_dmg = 0.0
        best_aoe_radius = 0.0
        for a in b["aoe_atks"]:
            am = _armor_mult(a["ap"], av)
            if am <= 0:
                continue
            raw = a["std"] * (1.0 - dur_pct) + a["dur"] * dur_pct
            dmg = raw * am
            if dmg > best_aoe_dmg:
                best_aoe_dmg = dmg
                best_aoe_radius = a["radius"]

        per_shot_dmg = best_direct_dmg if best_direct_dmg > 0 else best_aoe_dmg
        dot_dps = (
            b["dot_dps"] * _armor_mult(b["dot_ap"], av)
            if (b["dot_dps"] > 0 and not path.get("is_weakspot"))
            else 0.0
        )

        if per_shot_dmg <= 0 and dot_dps <= 0:
            continue

        rps = b["rpm"] / 60.0
        if hit_diff >= 0.35:
            aimed_rps = min(
                rps,
                1.0 / (0.09 + hit_diff * (0.14 + b["recoil"] / 75.0) + max(0.0, (55.0 - b["ergo"]) / 200.0)),
            )
        else:
            aimed_rps = rps

        if b["is_arc"]:
            per_shot_dmg *= 0.82

        max_push = max((a["push"] for a in b["direct_atks"]), default=10.0)
        push_delay = 0.22 if max_push >= 40 else 0.0

        # Compute TTK & practical shots
        if per_shot_dmg > 0:
            raw_per_hit = per_shot_dmg + (dot_dps / max(1.0, aimed_rps))
            hits_needed = max(1, math.ceil(hp / max(1.0, raw_per_hit)))
            if hits_needed == 1 and eff >= 0.45:
                shots = 1
                extra_aim = (1.0 - eff) * 0.75
            else:
                shots = max(hits_needed, math.ceil(hits_needed / max(0.12, eff)))
                extra_aim = 0.0
            firing_time = (shots - 1) * ((1.0 / max(0.2, aimed_rps)) + push_delay)
            aim_delay = 0.12 + hit_diff * 0.28 + path.get("flank_delay_s", 0.0) + b["charge_s"] + extra_aim
            total_ttk = firing_time + aim_delay
        else:
            total_ttk = hp / max(1.0, dot_dps) + 0.25 + path.get("flank_delay_s", 0.0)
            shots = max(1, math.ceil(total_ttk * 5))

        # Magazine & reload cycle throughput
        cap = b["cap"]
        if cap < 999:
            kills_per_mag = cap / max(1.0, shots)
            if kills_per_mag < 1.0:
                reloads_needed = math.ceil(shots / cap) - 1
                total_ttk += reloads_needed * b["reload_s"]
            eff_reload = b["reload_s"] * 1.45 if b["reload_kind"] == "rounds" else b["reload_s"]
            if b["is_expendable"] and b["cooldown_s"] > 0:
                eff_reload = max(eff_reload, b["cooldown_s"] * 0.5)
            mag_cycle_time = (cap / max(0.5, aimed_rps)) + eff_reload
            sustained_kpm = (kills_per_mag / max(0.5, mag_cycle_time)) * 60.0
            if (cap <= 2 and eff_reload >= 2.0) or b["is_expendable"]:
                sustained_kpm = min(sustained_kpm, 10.0)
        else:
            sustained_kpm = (60.0 / max(0.35, total_ttk)) * 0.78

        # Multi-hit cluster bonus (AoE splash or Arc chain)
        cluster_bonus = 1.0
        if best_aoe_radius >= 2.5:
            cluster_bonus = min(2.8, 1.0 + (best_aoe_radius - 1.5) * 0.35 * path["cluster"])
        elif b["is_arc"]:
            cluster_bonus = b["arc_chain"]
        elif b["is_spray"]:
            cluster_bonus = 1.65 * path["cluster"]

        kpm_with_cluster = sustained_kpm * cluster_bonus

        cand = {
            "ttk": round(total_ttk, 2),
            "shots": shots,
            "kpm": kpm_with_cluster,
            "heavy_credit": path.get("heavy_credit", 1.0),
            "note_zh": path["note_zh"],
            "note_en": path["note_en"],
        }
        if best is None or cand["ttk"] < best["ttk"]:
            best = cand

    return best or {"ttk": None, "shots": None, "kpm": 0.0, "note_zh": "无法击穿/够不着", "note_en": "No pen / out of range"}


def simulate_weapon_all_fronts(item: dict, attack_pen_fn, demo_metrics: dict, elements: list[str]) -> tuple[dict, dict, float]:
    """Simulate a primary/secondary/throwable across all 3 fronts."""
    cat = item.get("category") or "primary"
    traits = set(item.get("traitIds") or [])

    if cat == "throwable":
        return _simulate_throwable_all_fronts(item, attack_pen_fn, demo_metrics, elements)

    b = _extract_ballistics(item, attack_pen_fn)
    radar_by_front = {}
    benchmarks_by_front = {}

    for front in FRONTS:
        enemies = FRONT_ENEMIES[front]
        chaff_scores = []
        med_scores = []
        heavy_scores = []
        bench = []

        for en in enemies:
            sim = _simulate_enemy(b, en)
            ttk = sim["ttk"]
            kpm = sim["kpm"]
            # Convert KPM + TTK into 0-10 effectiveness for this enemy
            if ttk is None:
                sc = 0.0
            else:
                if en["role"] == "chaff":
                    eff_rate = kpm / (1.0 + max(0.0, ttk - 0.35) * 1.15)
                    denom = 38.0 if front == "automatons" else 68.0
                    sc = 10.0 * (1.0 - math.exp(-eff_rate / denom))
                elif en["role"] == "medium":
                    eff_rate = kpm / (1.0 + max(0.0, ttk - 0.6) * 0.85)
                    sc = 10.0 * (1.0 - math.exp(-eff_rate / 24.0))
                else:
                    hc = sim.get("heavy_credit", 1.0)
                    burst_sc = 10.0 * (1.0 - math.exp(-5.0 / max(0.35, ttk)))
                    kpm_sc = 10.0 * (1.0 - math.exp(-kpm / 2.2))
                    sc = hc * (burst_sc * 0.68 + kpm_sc * 0.32)

            if en["role"] == "chaff":
                chaff_scores.append(sc * en["weight"])
            elif en["role"] == "medium":
                med_scores.append(sc * en["weight"])
            else:
                heavy_scores.append(sc * en["weight"])

            if len(bench) < 3 and en["id"] in ("warrior", "hive_guard", "charger", "devastator", "strider", "hulk", "voteless", "overseer", "harvester"):
                bench.append({
                    "enemyZh": en["zh"],
                    "enemyEn": en["en"],
                    "shots": sim["shots"],
                    "ttkS": sim["ttk"],
                    "noteZh": sim["note_zh"],
                    "noteEn": sim["note_en"],
                })

        chaff_w = sum(e["weight"] for e in enemies if e["role"] == "chaff")
        med_w = sum(e["weight"] for e in enemies if e["role"] == "medium")
        heavy_w = sum(e["weight"] for e in enemies if e["role"] == "heavy")

        chaff_avg = sum(chaff_scores) / max(1.0, chaff_w)
        med_avg = sum(med_scores) / max(1.0, med_w)
        heavy_avg = sum(heavy_scores) / max(1.0, heavy_w)

        cc = chaff_avg * (0.45 if front == "automatons" else 0.78) + med_avg * (0.55 if front == "automatons" else 0.22)
        if cat == "secondary":
            cc *= 0.65
        at = heavy_avg * 0.78 + med_avg * 0.22

        # Front-accurate demolition
        dm_val = demo_metrics["maxDemolition"]
        if front == "terminids":
            dm = 8.2 if dm_val >= 40 else (7.0 if demo_metrics["hasExplosive20Demo"] else 1.0)
        elif front == "illuminate":
            dm = 8.5 if demo_metrics["ap5ExplosiveDamage"] >= 500 else (7.0 if demo_metrics["hasExplosive20Demo"] else (5.0 if demo_metrics["hasAp5Direct"] else 1.0))
        else:
            dm = 8.0 if dm_val >= 40 else (7.0 if demo_metrics["hasExplosive20Demo"] else (5.0 if demo_metrics["hasAp5Direct"] else 1.0))

        # Control
        max_stagger = max(((a.get("forces") or {}).get("stagger") or 0) for a in (item.get("attacks") or [{}]))
        ctrl = 1.5 + min(2.5, max_stagger / 16.0)
        if "stun" in traits:
            ctrl += 3.5
        if "gas" in elements:
            ctrl += 3.5
        if "arc" in elements:
            ctrl += 2.2
        if "stimulative" in traits:
            ctrl += 5.0

        # Sustain
        if b["is_heat"]:
            sus = 7.8
        elif b["cap"] <= 2 and b["spare"] <= 2:
            sus = 1.5
        elif b["reload_kind"] == "rounds":
            sus = 2.5 + min(3.0, b["spare"] / 25.0) + max(0.0, (2.2 - b["reload_s"]) * 0.5)
        else:
            sus = 2.2 + min(3.2, b["spare"] * 0.35) + min(1.5, b["cap"] / 35.0) - max(0.0, (b["reload_s"] - 2.2) * 0.6)

        # Mobility
        if cat == "secondary":
            mob = 3.8 + min(2.2, b["ergo"] / 35.0)
        else:
            mob = 2.6 + min(2.8, b["ergo"] / 25.0)
            if "one-handed" in traits:
                mob += 1.4
            if "suppressed" in traits:
                mob += 0.5

        radar_by_front[front] = {
            "crowdClear": clamp(cc),
            "antiTank": clamp(at),
            "demolition": clamp(dm),
            "control": clamp(ctrl),
            "sustain": clamp(sus),
            "selfDefense": clamp(mob),
        }
        benchmarks_by_front[front] = bench

    chaos = _compute_chaos(item, elements)
    return radar_by_front, benchmarks_by_front, chaos


def _simulate_throwable_all_fronts(item: dict, attack_pen_fn, demo_metrics: dict, elements: list[str]) -> tuple[dict, dict, float]:
    traits = set(item.get("traitIds") or [])
    throwable = item.get("throwable") or {}
    cap = float(throwable.get("capacity") or 4)
    item_id = item.get("id") or ""

    max_radius = max(((a.get("area") or {}).get("outerRadiusM") or 0) for a in (item.get("attacks") or [{}]))
    is_utility = "stun" in traits or "smoke" in item_id or "knife" in item_id

    radar_by_front = {}
    benchmarks_by_front = {}
    for front in FRONTS:
        if is_utility:
            cc = 1.2
        elif "thermite" in item_id:
            cc = 1.5
        else:
            cc = min(6.8, 3.0 + min(2.5, max_radius * 0.35) + (1.0 if ("fire" in elements or "gas" in elements) else 0.0))

        at = 6.8 if demo_metrics["hasAp5Direct"] else (3.2 if "heavy-armor-penetrating" in traits else 1.0)
        if demo_metrics["maxDemolition"] >= 40:
            dm = 6.8
        elif demo_metrics["hasExplosive20Demo"]:
            dm = 5.8
        else:
            dm = 0.8

        ctrl = 8.5 if ("stun" in traits or "gas" in elements) else (6.5 if "smoke" in item_id else 3.0)
        sus = clamp(2.2 + min(3.2, cap * 0.65))
        mob = 4.5

        radar_by_front[front] = {
            "crowdClear": clamp(cc),
            "antiTank": clamp(at),
            "demolition": clamp(dm),
            "control": clamp(ctrl),
            "sustain": sus,
            "selfDefense": mob,
        }
        benchmarks_by_front[front] = []

    return radar_by_front, benchmarks_by_front, _compute_chaos(item, elements)


def simulate_stratagem_all_fronts(item: dict, attack_pen_fn, demo_metrics: dict, elements: list[str]) -> tuple[dict, dict, float]:
    """Simulate a stratagem across all 3 fronts."""
    item_id = item.get("id") or ""
    kind = item.get("kind") or ""
    traits = set(item.get("traitIds") or [])

    if item_id in ("orbital-confetti", "eagle-fly-by", "cqc-1-one-true-flag"):
        zero = {"crowdClear": 0.5, "antiTank": 0.5, "demolition": 0.5, "control": 0.5, "sustain": 3.0, "selfDefense": 3.0}
        return {f: dict(zero) for f in FRONTS}, {f: [] for f in FRONTS}, 0.0

    # Support weapons use the exact same physics TTK simulator!
    if kind == "support_weapon" and (item.get("attacks") or []):
        b = _extract_ballistics(item, attack_pen_fn)
        radar_by_front = {}
        benchmarks_by_front = {}
        for front in FRONTS:
            enemies = FRONT_ENEMIES[front]
            chaff_s, med_s, heavy_s, bench = [], [], [], []
            for en in enemies:
                sim = _simulate_enemy(b, en)
                ttk, kpm = sim["ttk"], sim["kpm"]
                if ttk is None:
                    sc = 0.0
                elif en["role"] == "chaff":
                    eff_rate = kpm / (1.0 + max(0.0, ttk - 0.35) * 1.15)
                    denom = 38.0 if front == "automatons" else 68.0
                    sc = 10.0 * (1.0 - math.exp(-eff_rate / denom))
                elif en["role"] == "medium":
                    eff_rate = kpm / (1.0 + max(0.0, ttk - 0.6) * 0.85)
                    sc = 10.0 * (1.0 - math.exp(-eff_rate / 24.0))
                else:
                    hc = sim.get("heavy_credit", 1.0)
                    burst_sc = 10.0 * (1.0 - math.exp(-5.0 / max(0.35, ttk)))
                    kpm_sc = 10.0 * (1.0 - math.exp(-kpm / 2.2))
                    sc = hc * (burst_sc * 0.68 + kpm_sc * 0.32)

                if en["role"] == "chaff":
                    chaff_s.append(sc * en["weight"])
                elif en["role"] == "medium":
                    med_s.append(sc * en["weight"])
                else:
                    heavy_s.append(sc * en["weight"])

                if len(bench) < 3 and en["id"] in ("warrior", "charger", "bile_titan", "devastator", "hulk", "gunship", "voteless", "overseer", "harvester"):
                    bench.append({
                        "enemyZh": en["zh"],
                        "enemyEn": en["en"],
                        "shots": sim["shots"],
                        "ttkS": sim["ttk"],
                        "noteZh": sim["note_zh"],
                        "noteEn": sim["note_en"],
                    })

            chaff_w = sum(e["weight"] for e in enemies if e["role"] == "chaff")
            med_w = sum(e["weight"] for e in enemies if e["role"] == "medium")
            heavy_w = sum(e["weight"] for e in enemies if e["role"] == "heavy")
            cc = (sum(chaff_s) / max(1.0, chaff_w)) * (0.45 if front == "automatons" else 0.78) + (sum(med_s) / max(1.0, med_w)) * (0.55 if front == "automatons" else 0.22)
            at = (sum(heavy_s) / max(1.0, heavy_w)) * 0.90 + (sum(med_s) / max(1.0, med_w)) * 0.10

            dm_val = demo_metrics["maxDemolition"]
            if front == "terminids":
                dm = 8.2 if dm_val >= 40 else (7.0 if demo_metrics["hasExplosive20Demo"] else 1.0)
            else:
                dm = 8.2 if dm_val >= 40 else (7.0 if demo_metrics["hasExplosive20Demo"] else (5.2 if demo_metrics["hasAp5Direct"] else 1.0))

            ctrl = 6.5 if ("arc" in elements or "gas" in elements) else 3.8
            sus = 8.0 if b["is_heat"] else (7.5 if "expendable" in traits else (4.8 if "stationary-reload" in traits else 5.8))
            mob = 3.5 if "stationary-reload" in traits else 5.2

            radar_by_front[front] = {
                "crowdClear": clamp(cc),
                "antiTank": clamp(at),
                "demolition": clamp(dm),
                "control": clamp(ctrl),
                "sustain": clamp(sus),
                "selfDefense": clamp(mob),
            }
            benchmarks_by_front[front] = bench
        return radar_by_front, benchmarks_by_front, _compute_chaos(item, elements)

    # Non-support stratagems (Eagle, Orbital, Sentry, Emplacement, Backpack, Vehicle)
    cd = float(item.get("cooldownS") or 120.0)
    uses = item.get("uses")
    max_std = max(((a.get("damage") or {}).get("standard") or 0) for a in (item.get("attacks") or [{}]))
    max_radius = max(((a.get("area") or {}).get("outerRadiusM") or 0) for a in (item.get("attacks") or [{}]))
    text = f"{item_id} {item.get('name', '')}".lower()

    radar_by_front = {}
    for front in FRONTS:
        if "smoke" in text or "ems" in text or item_id == "fx-12-shield-generator-relay":
            cc, at = 0.5, 0.5
        elif kind in ("eagle", "orbital"):
            cc = 4.5 + min(3.5, max_radius * 0.22) + (1.8 if ("fire" in elements or "gas" in elements or "cluster" in text or "airburst" in text) else 0.0)
            if item_id in ("orbital-precision-strike", "orbital-railcannon-strike"):
                cc = 2.0
            if item_id == "eagle-500kg-bomb":
                at = 8.6
            elif item_id in ("orbital-precision-strike", "orbital-laser"):
                at = 7.6
            elif item_id == "eagle-airstrike":
                at = 7.2
            elif item_id in ("orbital-railcannon-strike", "eagle-110mm-rocket-pods", "orbital-120mm-he-barrage", "orbital-380mm-he-barrage", "orbital-walking-barrage"):
                at = 6.3
            elif item_id in ("eagle-strafing-run", "orbital-gatling-barrage"):
                at = 5.0 if front == "automatons" else 4.4
            else:
                at = 5.2 if max_std >= 400 else 2.5
            if front == "automatons" and ("napalm" in text or "fire" in elements):
                cc *= 0.68
            if front == "illuminate" and demo_metrics["ap5ExplosiveDamage"] >= 500:
                at = min(10.0, at + 0.4)
        elif kind == "sentry":
            cc = 7.5 if ("gatling" in text or "machine-gun" in text or "flame" in text or "tesla" in text) else 5.2
            at = 7.8 if demo_metrics["hasAp5Direct"] else 2.5
            if front == "automatons" and "flame" in text:
                cc *= 0.6
        elif kind == "backpack":
            cc = 6.8 if ("guard-dog" in text or "rover" in text or "hot-dog" in text or "k-9" in text) else 1.0
            if "hellbomb" in text:
                cc = 8.0
            at = 8.8 if "hellbomb" in text else 2.0
        elif "mine" in text:
            cc = 5.6
            at = 4.2 if demo_metrics["hasAp5Direct"] else 1.5
        elif "frv" in text:
            cc = 5.6
            at = 3.2 if demo_metrics["hasAp5Direct"] else 2.0
        else:
            cc = 6.0
            at = 7.6 if demo_metrics["hasAp5Direct"] else 2.5

        dm_val = demo_metrics["maxDemolition"]
        if "mine" in text:
            dm = 1.0
        elif front == "terminids":
            dm = 9.2 if dm_val >= 50 else (8.2 if dm_val >= 40 else (7.0 if demo_metrics["hasExplosive20Demo"] else 1.0))
        elif front == "illuminate":
            dm = 9.5 if demo_metrics["ap5ExplosiveDamage"] >= 500 else (8.2 if dm_val >= 40 else (7.0 if demo_metrics["hasExplosive20Demo"] else (5.2 if demo_metrics["hasAp5Direct"] else 1.0)))
        else:
            dm = 10.0 if demo_metrics["bypassesJammer"] else (9.0 if dm_val >= 50 else (8.2 if dm_val >= 40 else (7.0 if demo_metrics["hasExplosive20Demo"] else (5.2 if demo_metrics["hasAp5Direct"] else 1.0))))

        ctrl = 8.5 if ("ems" in text or "smoke" in text or "shield" in text or "gas" in elements) else (5.5 if kind == "sentry" else 3.8)
        sus = 7.5 if kind == "eagle" else (8.0 if kind == "backpack" else (3.5 if (uses is not None and str(uses).isdigit() and int(uses) <= 3) else (7.2 if cd <= 90 else 5.5)))
        mob = 9.2 if ("jump" in text or "hover" in text or "warp" in text or "frv" in text) else (3.5 if item_id.startswith("exo-") else (2.5 if ("mine" in text or kind == "emplacement") else (7.5 if kind == "eagle" else 5.2)))

        radar_by_front[front] = {
            "crowdClear": clamp(cc),
            "antiTank": clamp(at),
            "demolition": clamp(dm),
            "control": clamp(ctrl),
            "sustain": clamp(sus),
            "selfDefense": clamp(mob),
        }

    return radar_by_front, {f: [] for f in FRONTS}, _compute_chaos(item, elements)


def _compute_chaos(item: dict, elements: list[str]) -> float:
    item_id = item.get("id") or ""
    traits = set(item.get("traitIds") or [])
    text = f"{item_id} {item.get('name', '')}".lower()
    attacks = item.get("attacks") or [{}]
    max_inner = max(((a.get("area") or {}).get("innerRadiusM") or 0) for a in attacks)
    max_outer = max(((a.get("area") or {}).get("outerRadiusM") or 0) for a in attacks)
    # Prone reduces outer-radius blast damage by 90%, so inner lethal radius dominates.
    eff_radius = max_inner + max(0.0, max_outer - max_inner) * 0.25

    chaos = 0.0
    if "arc" in elements:
        if "k-9" in text:
            chaos = 10.0
        elif "tesla" in text:
            chaos = 8.8
        else:
            chaos = 7.5 if item.get("kind") else 7.0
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
        if "anti-tank" in text:
            chaos = 3.5
        elif "gas" in elements:
            chaos = 2.6
        else:
            chaos = 7.8
    elif item.get("kind") == "orbital" and ("barrage" in text or "airburst" in text):
        chaos = 3.2
    elif "gas" in elements:
        chaos = 2.4 if item.get("kind") else 2.3
    elif "fire" in elements:
        chaos = 2.6 if item.get("kind") else 2.4
    elif max_inner >= 8.0:
        chaos = 3.8
    elif max_inner >= 4.0:
        chaos = min(3.8, 2.2 + (eff_radius - 4.0) * 0.4)
    elif max_outer >= 5.0:
        chaos = 1.5

    if "stun" in traits or "ems" in text or "smoke" in text or "shield" in text:
        chaos = min(chaos, 1.0)
    return clamp(chaos)

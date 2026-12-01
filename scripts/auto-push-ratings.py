#!/usr/bin/env python3
"""
Validate, test, commit, and push local ratings-override.json edits to GitHub,
and manage an optional Windows Task Scheduler job for periodic auto-push.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import platform
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RATINGS_REL = "src/data/ratings-override.json"
RATINGS_PATH = ROOT / RATINGS_REL
CATALOG_PATH = ROOT / "src" / "data" / "catalog.json"
LOG_PATH = ROOT / ".dev-logs" / "push-ratings.log"
TASK_NAME = "HD2BuilderAutoPushRatings"

NUMERIC_FIELDS = {
    "crowdClear",
    "antiTank",
    "demolition",
    "control",
    "sustain",
    "selfDefense",
    "chaffClear",
    "mediumKill",
    "chaos",
}


def append_log(message: str) -> None:
    LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    ts = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with open(LOG_PATH, "a", encoding="utf-8") as f:
        f.write(f"[{ts}] {message}\n")


def run_cmd(
    args: list[str], *, check: bool = False, capture: bool = True
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        args,
        cwd=ROOT,
        text=True,
        encoding="utf-8",
        errors="replace",
        capture_output=capture,
        check=check,
    )


def validate_ratings_file() -> tuple[dict, list[str]]:
    errors: list[str] = []
    if not RATINGS_PATH.exists():
        return {}, [f"Missing file: {RATINGS_PATH}"]
    try:
        data = json.loads(RATINGS_PATH.read_text(encoding="utf-8"))
    except Exception as exc:
        return {}, [f"Invalid JSON in {RATINGS_REL}: {exc}"]

    if not isinstance(data, dict):
        return {}, ["Root of ratings-override.json must be an object"]

    try:
        cat = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
        valid_weapons = {w["id"] for w in cat.get("weapons", [])}
        valid_strats = {s["id"] for s in cat.get("stratagems", [])}
    except Exception as exc:
        return {}, [f"Failed to read catalog.json: {exc}"]

    for sec, valid_ids in (("weapons", valid_weapons), ("stratagems", valid_strats)):
        sec_map = data.get(sec)
        if not isinstance(sec_map, dict):
            errors.append(f"Missing or non-object section '{sec}'")
            continue
        for item_id, entry in sec_map.items():
            if item_id not in valid_ids:
                errors.append(f"Unknown {sec} ID: {item_id}")
                continue
            if not isinstance(entry, dict):
                errors.append(f"Entry {sec}.{item_id} must be an object")
                continue
            if "chaos" in entry:
                v = entry["chaos"]
                if not isinstance(v, (int, float)) or isinstance(v, bool) or not (0 <= v <= 10):
                    errors.append(f"Invalid chaos on {sec}.{item_id}: {v}")
            for scope in ("all", "terminids", "automatons", "illuminate"):
                if scope not in entry:
                    continue
                scope_obj = entry[scope]
                if not isinstance(scope_obj, dict):
                    errors.append(f"Invalid scope {sec}.{item_id}.{scope}")
                    continue
                for fk, fv in scope_obj.items():
                    if fk not in NUMERIC_FIELDS:
                        errors.append(f"Unknown field {sec}.{item_id}.{scope}.{fk}")
                    elif not isinstance(fv, (int, float)) or isinstance(fv, bool) or not (0 <= fv <= 10):
                        errors.append(f"Out-of-range value {sec}.{item_id}.{scope}.{fk}={fv}")
    return data, errors


def summarize_diff_vs_head(current_data: dict) -> tuple[int, int, list[str]]:
    head_res = run_cmd(["git", "show", f"HEAD:{RATINGS_REL}"])
    if head_res.returncode != 0:
        return 0, 0, []
    try:
        head_data = json.loads(head_res.stdout)
    except Exception:
        return 0, 0, []

    changed_w: list[str] = []
    changed_s: list[str] = []
    for sec, bucket in (("weapons", changed_w), ("stratagems", changed_s)):
        cur_map = current_data.get(sec, {})
        head_map = head_data.get(sec, {})
        all_ids = sorted(set(cur_map.keys()) | set(head_map.keys()))
        for k in all_ids:
            if cur_map.get(k) != head_map.get(k):
                bucket.append(k)
    samples = (changed_w + changed_s)[:5]
    return len(changed_w), len(changed_s), samples


def query_schedule_status() -> dict:
    if platform.system() != "Windows":
        return {
            "supported": False,
            "enabled": False,
            "taskName": TASK_NAME,
            "nextRun": None,
            "scheduleSummary": "Windows Task Scheduler only",
        }
    res = run_cmd(["schtasks", "/Query", "/TN", TASK_NAME, "/FO", "LIST", "/V"])
    if res.returncode != 0:
        return {
            "supported": True,
            "enabled": False,
            "taskName": TASK_NAME,
            "nextRun": None,
            "scheduleSummary": "Not scheduled",
        }
    next_run = None
    sched_type = ""
    start_time = ""
    days = ""
    for line in res.stdout.splitlines():
        if ":" not in line:
            continue
        k, v = [p.strip() for p in line.split(":", 1)]
        kl = k.lower()
        if "next run time" in kl or "下次运行时间" in k:
            next_run = v
        elif "schedule type" in kl or "计划类型" in k:
            sched_type = v
        elif "start time" in kl or "开始时间" in k:
            start_time = v
        elif "days" in kl or "天" in k:
            days = v
    summary_parts = [p for p in (sched_type, days, start_time) if p and p != "N/A"]
    return {
        "supported": True,
        "enabled": True,
        "taskName": TASK_NAME,
        "nextRun": next_run,
        "scheduleSummary": " · ".join(summary_parts) if summary_parts else "Scheduled",
    }


def install_schedule(freq: str, time_str: str, day: str) -> int:
    if platform.system() != "Windows":
        print("Scheduled auto-push is only supported on Windows.", file=sys.stderr)
        return 1
    if not re.match(r"^\d{2}:\d{2}$", time_str):
        print(f"Invalid --time '{time_str}', expected HH:MM (24h).", file=sys.stderr)
        return 1
    hh, mm = map(int, time_str.split(":"))
    if not (0 <= hh <= 23 and 0 <= mm <= 59):
        print(f"Invalid --time '{time_str}'.", file=sys.stderr)
        return 1

    py_exe = sys.executable
    script_path = Path(__file__).resolve()
    tr = f'cmd /c cd /d "{ROOT}" && "{py_exe}" "{script_path}"'
    args = [
        "schtasks",
        "/Create",
        "/F",
        "/TN",
        TASK_NAME,
        "/SC",
        freq.upper(),
        "/ST",
        time_str,
        "/TR",
        tr,
    ]
    if freq.lower() == "weekly":
        args.extend(["/D", day.upper()])
    res = run_cmd(args)
    if res.returncode != 0:
        print(res.stderr or res.stdout, file=sys.stderr)
        return res.returncode
    print(res.stdout.strip() or f"Installed schedule {TASK_NAME} ({freq} @ {time_str}).")
    return 0


def remove_schedule() -> int:
    if platform.system() != "Windows":
        print("Scheduled auto-push is only supported on Windows.", file=sys.stderr)
        return 1
    res = run_cmd(["schtasks", "/Delete", "/TN", TASK_NAME, "/F"])
    if res.returncode != 0:
        msg = (res.stderr or res.stdout or "").strip()
        if "cannot find" in msg.lower() or "找不到" in msg:
            print(f"Schedule {TASK_NAME} is not installed.")
            return 0
        print(msg, file=sys.stderr)
        return res.returncode
    print(res.stdout.strip() or f"Removed schedule {TASK_NAME}.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate, test, and push ratings-override.json")
    parser.add_argument("--dry-run", action="store_true", help="Validate and show summary without committing/pushing")
    parser.add_argument("--skip-test", action="store_true", help="Skip running pnpm test before commit")
    parser.add_argument("--message", "-m", default="", help="Custom git commit message")
    parser.add_argument("--status-schedule", action="store_true", help="Print Windows schedule status as JSON")
    parser.add_argument("--install-schedule", action="store_true", help="Install/update Windows scheduled auto-push")
    parser.add_argument("--remove-schedule", action="store_true", help="Remove Windows scheduled auto-push")
    parser.add_argument("--freq", choices=["daily", "weekly"], default="daily", help="Schedule frequency")
    parser.add_argument("--time", default="23:00", help="Schedule time in HH:MM (24h)")
    parser.add_argument(
        "--day",
        choices=["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
        default="SUN",
        help="Day of week for weekly schedule",
    )
    args = parser.parse_args()

    if args.status_schedule:
        print(json.dumps(query_schedule_status(), ensure_ascii=False))
        return 0
    if args.install_schedule:
        return install_schedule(args.freq, args.time, args.day)
    if args.remove_schedule:
        return remove_schedule()

    data, errors = validate_ratings_file()
    if errors:
        msg = "Validation failed:\n" + "\n".join(f"  - {e}" for e in errors[:20])
        print(msg, file=sys.stderr)
        append_log(f"ERROR validation: {errors[0]}")
        return 1

    branch_res = run_cmd(["git", "rev-parse", "--abbrev-ref", "HEAD"])
    if branch_res.returncode != 0:
        print(branch_res.stderr or "Failed to detect git branch", file=sys.stderr)
        return 1
    branch = branch_res.stdout.strip()

    status_res = run_cmd(["git", "status", "--porcelain", "--", RATINGS_REL])
    ratings_dirty = bool(status_res.stdout.strip())

    ahead_res = run_cmd(["git", "rev-list", "--count", "@{u}..HEAD"])
    ahead_count = int(ahead_res.stdout.strip()) if ahead_res.returncode == 0 and ahead_res.stdout.strip().isdigit() else 0

    if not ratings_dirty and ahead_count == 0:
        print("No rating changes to push.")
        append_log("SKIP no rating changes")
        return 0

    if ratings_dirty:
        w_cnt, s_cnt, samples = summarize_diff_vs_head(data)
        today = dt.date.today().isoformat()
        commit_msg = args.message.strip() or f"chore(ratings): tune {w_cnt} weapons, {s_cnt} stratagems ({today})"
        if not args.skip_test:
            pnpm_bin = shutil.which("pnpm") or shutil.which("pnpm.cmd") or "pnpm"
            print("Running pnpm test...")
            test_res = run_cmd([pnpm_bin, "test"])
            if test_res.returncode != 0:
                print(test_res.stdout)
                print(test_res.stderr, file=sys.stderr)
                append_log("ERROR pnpm test failed")
                return 1
        if args.dry_run:
            print(f"[DRY-RUN] Would commit '{commit_msg}' (samples: {', '.join(samples)}) and push to origin/{branch}")
            return 0

        add_res = run_cmd(["git", "add", "--", RATINGS_REL])
        if add_res.returncode != 0:
            print(add_res.stderr or add_res.stdout, file=sys.stderr)
            return 1
        commit_res = run_cmd(["git", "commit", "-m", commit_msg])
        if commit_res.returncode != 0:
            print(commit_res.stderr or commit_res.stdout, file=sys.stderr)
            append_log(f"ERROR git commit failed: {commit_res.stderr.strip()}")
            return 1
        print(commit_res.stdout.strip())
    elif args.dry_run:
        print(f"[DRY-RUN] {ahead_count} unpushed commit(s) ready to push to origin/{branch}")
        return 0

    print(f"Rebasing onto origin/{branch}...")
    pull_res = run_cmd(["git", "pull", "--rebase", "--autostash", "origin", branch])
    if pull_res.returncode != 0:
        print(pull_res.stdout)
        print(pull_res.stderr, file=sys.stderr)
        run_cmd(["git", "rebase", "--abort"])
        append_log(f"ERROR git pull --rebase failed: {pull_res.stderr.strip()}")
        return 1

    print(f"Pushing to origin/{branch}...")
    push_res = run_cmd(["git", "push", "origin", branch])
    if push_res.returncode != 0:
        print(push_res.stdout)
        print(push_res.stderr, file=sys.stderr)
        append_log(f"ERROR git push failed: {push_res.stderr.strip()}")
        return 1

    head_sha = run_cmd(["git", "rev-parse", "--short", "HEAD"]).stdout.strip()
    print(f"Successfully pushed {head_sha} to origin/{branch}.")
    append_log(f"OK pushed {head_sha} to origin/{branch}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

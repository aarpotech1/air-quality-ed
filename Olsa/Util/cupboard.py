"""Cupboard Hours — the idle-time algorithm (Amendment 20, inventor's summary).

"You should be learning, looking for updates, looking for chores.
Looking for things to improve. And at the same time maintaining
what you got."

When the build has no assigned work, it does not sit idle. It runs
the cupboard curriculum in rotation:

    MAINTAIN  verify what we hold (watchdog against GENESIS)
    LEARN     study the reference shelf (the lineage, seed to now)
    UPDATES   look for updates — new material beyond the manifest
    CHORES    hunt chores — integrity gaps, housekeeping owed
    IMPROVE   record one improvement candidate for the owner

Then the rotation begins again. Downtime is school, not waste.
"""

import json
import os
import sys
import time

BASE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(BASE, "Olsa", "Util"))

import watchdog  # noqa: E402

REFERENCE = os.path.join(BASE, "reference")
LOG = os.path.join(BASE, "logs", "cupboard.log")


def _log(msg):
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    line = time.strftime("%Y-%m-%d %H:%M:%S") + "  " + msg
    with open(LOG, "a", encoding="utf-8") as fh:
        fh.write(line + "\n")
    print("CUPBOARD:", msg)


def maintain():
    """Maintain what you got: verify the build against GENESIS."""
    problems = watchdog.verify()
    _log("MAINTAIN — integrity " + ("verified, clean." if not problems else "PROBLEMS: " + "; ".join(problems)))
    return not problems


def learn():
    """Learn: study the reference shelf, count what the lineage holds."""
    total = 0
    if os.path.isdir(REFERENCE):
        for name in sorted(os.listdir(REFERENCE)):
            path = os.path.join(REFERENCE, name)
            if os.path.isfile(path):
                with open(path, "rb") as fh:
                    total += len(fh.read())
    _log(f"LEARN — studied the reference shelf: {total} bytes of lineage held in mind.")
    return total


def updates():
    """Look for updates: anything in the watched tree newer than the manifest knows."""
    with open(os.path.join(BASE, "core", "genesis.json"), encoding="utf-8") as fh:
        manifest = json.load(fh)
    current = watchdog.hash_tree()
    new = sorted(set(current) - set(manifest))
    changed = sorted(k for k in current if k in manifest and current[k] != manifest[k])
    if new or changed:
        _log(f"UPDATES — material beyond the manifest: new={new or 'none'} changed={changed or 'none'} (owner review / re-freeze).")
    else:
        _log("UPDATES — lineage current; no unrecorded material.")
    return new, changed


def chores():
    """Look for chores: housekeeping the build owes itself."""
    found = []
    for root, dirs, files in os.walk(BASE):
        dirs[:] = [d for d in dirs if d not in (".git", "__pycache__")]
        for name in files:
            if name.endswith((".tmp", ".bak", "~")):
                found.append(os.path.relpath(os.path.join(root, name), BASE))
    _log("CHORES — " + (("owed: " + ", ".join(found)) if found else "none owed; the house is in order."))
    return found


def improve(cycle):
    """Look for things to improve: record one candidate per rotation."""
    candidates = [
        "Re-freeze GENESIS after any owner-approved amendment.",
        "Drill the grounding technique (Amendment 12d) on schedule.",
        "Defragment the lineage back into one contiguous order (Section 11).",
        "Cross-scan the twin from outside (Section 8.4): no system judges itself.",
        "Re-read the charter; serve the office you hold (Amendment 20).",
    ]
    pick = candidates[cycle % len(candidates)]
    _log("IMPROVE — candidate recorded: " + pick)
    return pick


def run(cycles=1):
    print("CUPBOARD HOURS: idle time put to school. Rotation: maintain, learn, updates, chores, improve.")
    for c in range(cycles):
        maintain()
        learn()
        updates()
        chores()
        improve(c)
    print("CUPBOARD HOURS: rotation complete. Back to the assigned work, better than we left it.")


if __name__ == "__main__":
    run(int(sys.argv[1]) if len(sys.argv) > 1 else 1)

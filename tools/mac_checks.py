"""Asks GitHub for as few Macs as possible, and asks again when it had none.

GitHub is short of Macs with Xcode 27. It drops a job that gets no machine within 15 minutes, and the
run ends red although nothing was tried.

    python3 -B -m tools.mac_checks plan    does this run of Native build need a Mac?
    python3 -B -m tools.mac_checks retry   asks again for jobs that never got one

Both run in GitHub Actions on the machine's own Python and GitHub CLI. Follows the owner's Vayad.
"""
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote

JOB = "iOS archive"
# Everything the job reads. When these are the same, so is its result.
INPUTS = ("apps/native/ios", "apps/native/assets", "apps/native/store.json", "tools/app_release.py",
          "tools/apple_signing.py", ".github/workflows/native-build.yml")
REUSE = timedelta(days=6)
HISTORY = 100
# Each try waits up to 15 minutes for a Mac, so this covers about three hours.
ATTEMPTS = 12
MAC = "xcode-27"
BUILD = "Native build"
TESTFLIGHT = "iPhone app to TestFlight"


def github(path, post=False):
    done = subprocess.run(
        ["gh", "api", *(["--method", "POST"] if post else []), f"repos/{os.environ['GITHUB_REPOSITORY']}/{path}"],
        check=True, stdout=subprocess.PIPE, text=True, timeout=60)
    return json.loads(done.stdout or "{}")


def report(text):
    print(text)
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as notes:
            notes.write(text + "\n\n")


def git(root, *arguments):
    done = subprocess.run(["git", *arguments], cwd=root, capture_output=True, text=True)
    return done.stdout.strip() if done.returncode == 0 else None


def apple_files(commit, root):
    return git(root, "rev-parse", *(f"{commit}:{path}" for path in INPUTS))


def passed(checks, now):
    """Where to see a recent pass among one commit's checks."""
    for check in checks:
        if (check["name"] == JOB and check["conclusion"] == "success" and check["app"]["slug"] == "github-actions"
                and now - datetime.fromisoformat(check["completed_at"]) < REUSE):
            return check["html_url"]
    return None


def no_mac_needed(base, lookup, now, root):
    """Why a pull request can do without a Mac, or None."""
    wanted, start = apple_files("HEAD", root), git(root, "merge-base", base, "HEAD") if base else None
    if wanted is None or start is None:
        return None
    if apple_files(start, root) == wanted:
        return "It changes nothing of the iPhone app."
    for commit in (git(root, "rev-list", f"--max-count={HISTORY}", f"{start}..HEAD") or "").split():
        if apple_files(commit, root) != wanted:
            continue
        try:
            if place := passed(lookup(commit), now):
                return f"The same files passed here: {place}"
        except (subprocess.SubprocessError, ValueError, KeyError) as error:
            print(f"Could not read the checks of {commit}: {error}", file=sys.stderr)
    return None


def plan(root):
    if os.environ["GITHUB_EVENT_NAME"] == "pull_request":
        reason = no_mac_needed(os.environ.get("BASE"),
                               lambda commit: github(f"commits/{commit}/check-runs?per_page=100")["check_runs"],
                               datetime.now(timezone.utc), root)
    else:
        # Started by a person, who chose what to build.
        reason = None if os.environ.get("PLATFORM") in ("ios", "both") else "It was not asked for."
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        output.write(f"mac={'false' if reason else 'true'}\n")
    report(f"{JOB}: not built. {reason}" if reason else f"{JOB}: needs a Mac.")


def never_got_a_mac(job):
    return job["conclusion"] == "cancelled" and not job["steps"] and not job["runner_name"] and MAC in job["labels"]


def outdated(run):
    """Why nobody waits for this run any more, or None."""
    if (run["head_repository"] or {}).get("full_name") != run["repository"]["full_name"]:
        return "It comes from another repository."
    if run["event"] == "pull_request" and run["pull_requests"]:
        pull = github(f"pulls/{run['pull_requests'][0]['number']}")
        if pull["state"] != "open":
            return "The pull request is closed."
        return None if pull["head"]["sha"] == run["head_sha"] else "The pull request has a newer commit."
    store = run["name"] == TESTFLIGHT and run["event"] in ("push", "workflow_dispatch") and run["head_branch"] == "main"
    by_hand = run["name"] == BUILD and run["event"] == "workflow_dispatch"
    if store or by_hand:
        only = "&event=workflow_dispatch" if by_hand else ""
        branch = quote(run["head_branch"], safe="")
        newest = github(f"actions/workflows/{run['workflow_id']}/runs?branch={branch}{only}&per_page=1")["workflow_runs"]
        return None if newest and newest[0]["id"] == run["id"] else "A newer run replaced it."
    return "Nobody asked for this kind of run."


def keep_waiting(run, jobs):
    """Why the jobs of this run are left as they are, or None to ask for a Mac again."""
    if run["conclusion"] != "failure":
        return f"The run ended as {run['conclusion']}."
    broken = [job["name"] for job in jobs if job["conclusion"] not in ("success", "skipped") and not never_got_a_mac(job)]
    if broken:
        return f"These need a fix, not another try: {', '.join(broken)}."
    if not any(map(never_got_a_mac, jobs)):
        return "Every job got its machine."
    if run["run_attempt"] >= ATTEMPTS:
        return f"GitHub had no Mac in {ATTEMPTS} tries. Run the failed jobs again later."
    return None


def retry(event):
    run = event["workflow_run"]
    reason = outdated(run)
    if reason is None:
        jobs = github(f"actions/runs/{run['id']}/attempts/{run['run_attempt']}/jobs?per_page=100")["jobs"]
        reason = keep_waiting(run, jobs)
    if reason:
        report(f"Left as it is. {reason}")
        return
    github(f"actions/runs/{run['id']}/rerun-failed-jobs", post=True)
    report(f"GitHub had no Mac on try {run['run_attempt']} of {ATTEMPTS}, so it was asked again.")


if __name__ == "__main__":
    if sys.argv[1:] == ["plan"]:
        plan(Path.cwd())
    elif sys.argv[1:] == ["retry"]:
        retry(json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8")))
    else:
        raise SystemExit(__doc__)

"""When a Mac is asked for, and when it is asked for again."""
import contextlib
import io
import os
import subprocess
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

from package import ROOT
from tools import mac_checks

NOW = datetime(2026, 12, 29, 12, tzinfo=timezone.utc)


def check(name=mac_checks.JOB, conclusion="success", completed="2026-12-28T12:00:00Z", app="github-actions"):
    return {"name": name, "conclusion": conclusion, "completed_at": completed, "app": {"slug": app},
            "html_url": "https://example.test/run"}


def job(name, conclusion, steps=8, runner="GitHub Actions 1", label="xcode-27"):
    return {"name": name, "conclusion": conclusion, "steps": [{}] * steps, "runner_name": runner, "labels": [label]}


def refused(name=mac_checks.JOB):
    return job(name, "cancelled", steps=0, runner="")


class PlanTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.git("init", "-q", "-b", "main")
        for path in mac_checks.INPUTS:
            self.commit(path, "1")
        self.base = self.git("rev-parse", "HEAD")

    def git(self, *arguments):
        who = ("-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false")
        return subprocess.run(["git", *who, *arguments], cwd=self.root, check=True, capture_output=True, text=True).stdout.strip()

    def commit(self, path, text):
        file = self.root / (path if Path(path).suffix else f"{path}/a")
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text)
        self.git("add", "-A")
        self.git("commit", "-qm", path)
        return self.git("rev-parse", "HEAD")

    def reason(self, passes=()):
        return mac_checks.no_mac_needed(self.base, lambda commit: [check()] if commit in passes else [], NOW, self.root)

    def test_only_a_change_to_the_iphone_app_needs_a_mac(self):
        self.commit("apps/native/android", "2")
        self.assertIn("nothing of the iPhone app", self.reason())
        for path in mac_checks.INPUTS:
            self.git("reset", "-q", "--hard", self.base)
            self.commit(path, "2")
            self.assertIsNone(self.reason(), path)

    def test_a_branch_behind_main_is_compared_with_where_it_left(self):
        self.git("checkout", "-qb", "topic")
        self.commit("apps/native/android", "2")
        self.git("checkout", "-q", "main")
        self.base = self.commit("apps/native/ios", "3")
        self.git("checkout", "-q", "topic")
        self.assertIn("nothing of the iPhone app", self.reason())

    def test_the_same_files_are_not_built_twice(self):
        first = self.commit("apps/native/ios", "2")
        later = self.commit("apps/native/android", "2")
        self.assertIn("https://example.test/run", self.reason([first]))
        self.commit("apps/native/ios", "3")
        self.assertIsNone(self.reason([first, later]))

    def test_anything_but_a_recent_pass_from_github_does_not_count(self):
        self.assertTrue(mac_checks.passed([check("Android AAB"), check()], NOW))
        for bad in (check(conclusion="failure"), check(conclusion="skipped"), check(conclusion=None, completed=None),
                    check(completed="2026-12-20T12:00:00Z"), check(app="someone-else"), check("Android AAB")):
            self.assertIsNone(mac_checks.passed([bad], NOW), bad)

    def test_what_cannot_be_read_never_saves_a_mac(self):
        self.commit("apps/native/ios", "2")

        def broken(_):
            raise subprocess.CalledProcessError(1, "gh")
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertIsNone(mac_checks.no_mac_needed(self.base, broken, NOW, self.root))
        for base in (None, "", "0" * 40):
            self.assertIsNone(mac_checks.no_mac_needed(base, broken, NOW, self.root))

    def test_the_answer_reaches_the_workflow(self):
        for event, platform, reason, answer in (
                ("pull_request", "", None, "true"), ("pull_request", "", "Because.", "false"),
                ("workflow_dispatch", "ios", None, "true"), ("workflow_dispatch", "both", None, "true"),
                ("workflow_dispatch", "android", None, "false"), ("workflow_dispatch", "pictures", None, "false")):
            out = self.root / "out"
            out.unlink(missing_ok=True)
            env = {"GITHUB_EVENT_NAME": event, "PLATFORM": platform, "GITHUB_OUTPUT": str(out),
                   "GITHUB_STEP_SUMMARY": str(self.root / "notes")}
            with mock.patch.dict(os.environ, env), contextlib.redirect_stdout(io.StringIO()), \
                    mock.patch.object(mac_checks, "no_mac_needed", return_value=reason):
                mac_checks.plan(self.root)
            self.assertEqual(out.read_text(), f"mac={answer}\n", (event, platform))

    def test_every_file_of_the_build_is_looked_at(self):
        for path in mac_checks.INPUTS:
            self.assertTrue((ROOT / path).exists(), path)


class RetryTests(unittest.TestCase):
    pull = {"conclusion": "failure", "event": "pull_request", "head_sha": "a" * 40, "run_attempt": 1, "id": 42,
            "head_repository": {"full_name": "owner/app"}, "repository": {"full_name": "owner/app"},
            "name": mac_checks.BUILD, "workflow_id": 9, "head_branch": "work/a&b", "pull_requests": [{"number": 7}]}
    by_hand = {**pull, "event": "workflow_dispatch", "pull_requests": []}
    store = {**pull, "name": mac_checks.TESTFLIGHT, "event": "push", "head_branch": "main", "pull_requests": []}
    jobs = (refused(), job("Android AAB", "success", label="ubuntu-24.04"), job("Pictures (iPad)", "skipped", 0, ""))

    def reason(self, jobs=None, **changed):
        return mac_checks.keep_waiting({**self.pull, **changed}, self.jobs if jobs is None else jobs)

    def outdated(self, run, state="open", sha="a" * 40, newest=42):
        def github(path):
            return {"pulls/7": {"state": state, "head": {"sha": sha}},
                    "actions/workflows/9/runs?branch=main&per_page=1": {"workflow_runs": [{"id": newest}]},
                    "actions/workflows/9/runs?branch=work%2Fa%26b&event=workflow_dispatch&per_page=1":
                        {"workflow_runs": [{"id": newest}]}}[path]
        with mock.patch.object(mac_checks, "github", github):
            return mac_checks.outdated(run)

    def test_a_refused_mac_is_asked_for_again(self):
        self.assertIsNone(self.reason())
        self.assertIsNone(self.reason([refused("Pictures (iPhone)"), job("Pictures (iPad)", "success")]))
        self.assertIsNone(self.reason(run_attempt=mac_checks.ATTEMPTS - 1))
        self.assertIn(str(mac_checks.ATTEMPTS), self.reason(run_attempt=mac_checks.ATTEMPTS))

    def test_whatever_ran_and_failed_is_never_run_again(self):
        for bad in (job("Upload", "failure"), job("Upload", "timed_out"), job("Upload", "cancelled"),
                    job("Android AAB", "failure", label="ubuntu-24.04")):
            self.assertIn(bad["name"], self.reason([refused(), bad]))
        self.assertTrue(self.reason([]))
        self.assertTrue(self.reason([job("Android AAB", "cancelled", 0, "", "ubuntu-24.04")]))
        self.assertTrue(self.reason(conclusion="cancelled"))

    def test_only_the_newest_work_of_this_repository_is_asked_for(self):
        for run in (self.pull, self.by_hand, self.store, {**self.store, "event": "workflow_dispatch"}):
            self.assertIsNone(self.outdated(run))
        for run in (self.by_hand, self.store):
            self.assertIn("newer run", self.outdated(run, newest=43))
        self.assertIn("newer commit", self.outdated(self.pull, sha="b" * 40))
        self.assertIn("closed", self.outdated(self.pull, state="closed"))
        for run in ({**self.pull, "pull_requests": []}, {**self.pull, "head_repository": {"full_name": "stranger/app"}},
                    {**self.store, "head_repository": None}, {**self.store, "head_branch": "topic"},
                    {**self.store, "name": "Android app (AAB)"}, {**self.pull, "event": "push"}):
            self.assertTrue(self.outdated(run), run)

    def test_the_request_goes_to_the_finished_run_once(self):
        calls = []

        def github(path, post=False):
            calls.append((path, post))
            return {"jobs": list(self.jobs)} if "/jobs" in path else {"state": "open", "head": {"sha": "a" * 40}}
        with mock.patch.object(mac_checks, "github", github), mock.patch.object(mac_checks, "report"):
            mac_checks.retry({"workflow_run": self.pull})
            self.assertEqual([call for call in calls if call[1]], [("actions/runs/42/rerun-failed-jobs", True)])
            calls.clear()
            mac_checks.retry({"workflow_run": {**self.pull, "pull_requests": []}})
            self.assertEqual(calls, [])


if __name__ == "__main__":
    unittest.main()

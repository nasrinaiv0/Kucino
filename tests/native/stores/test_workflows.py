"""What each workflow may do. Read as text, so nothing has to be installed."""
import re
import unittest
from pathlib import Path

from package import ROOT
from tools import app_release, mac_checks

FOLDER = ROOT / ".github/workflows"
# The four of the phone apps. Other workflows, such as the checks of the web app, answer for themselves.
OURS = ("android-aab.yml", "iphone-testflight.yml", "mac-retry.yml", "native-build.yml")
STORES = {"iphone-testflight.yml": 2, "android-aab.yml": 3}
PINNED = {"actions/checkout": "v7.0.1", "actions/upload-artifact": "v7.0.2", "actions/download-artifact": "v8.0.2"}


def text(name):
    return (FOLDER / name).read_text()


def jobs(name):
    blocks = re.split(r"(?m)^  (?=[a-z]+:$)", text(name).split("\njobs:\n")[1])[1:]
    return {block.split(":")[0]: re.sub(r"(?m)^\s*#.*\n", "", block) for block in blocks}


def paths(name):
    return re.findall(r"(?m)^      - '([^']+)'$", text(name).split("\njobs:\n")[0])


def starts(path, patterns):
    """GitHub's rule: the last pattern that fits decides."""
    answer = False
    for pattern in patterns:
        plain = pattern.lstrip("!")
        if path == plain or plain.endswith("/**") and path.startswith(plain[:-2]):
            answer = not pattern.startswith("!")
    return answer


class WorkflowTests(unittest.TestCase):
    def test_each_starts_as_it_should(self):
        started = {name: re.findall(r"(?m)^  (\w+):$", text(name).split("\non:\n")[1].split("\npermissions:")[0])
                   for name in OURS}
        self.assertEqual(started, {"android-aab.yml": ["push", "workflow_dispatch"],
                                   "iphone-testflight.yml": ["push", "workflow_dispatch"],
                                   "mac-retry.yml": ["workflow_run"],
                                   "native-build.yml": ["pull_request", "workflow_dispatch"]})
        for name in started:
            self.assertNotIn("pull_request_target", text(name))

    def test_actions_are_pinned_and_text_never_enters_a_command(self):
        for name in OURS:
            whole = text(name)
            for action, commit, version in re.findall(r"uses: ([^@\s]+)@(\S+) # (\S+)", whole):
                self.assertRegex(commit, r"^[0-9a-f]{40}$")
                self.assertEqual(version, PINNED[action])
            self.assertEqual(whole.count("uses: "), len(re.findall(r"uses: \S+@[0-9a-f]{40} # v", whole)))
            self.assertEqual(whole.count("actions/checkout@"), whole.count("persist-credentials: false"))
            for step in re.findall(r"(?m)^( *)(?:- )?run: (.*\n(?:\1   *.*\n|\n)*)", whole):
                self.assertNotIn("${{", step[1], name)

    def test_macs_are_only_asked_for_in_a_public_repository_and_by_the_iphone_app(self):
        found = {}
        for file in OURS:
            for name, block in jobs(file).items():
                # Every job says so itself, or waits for one that does.
                self.assertTrue("github.event.repository.private == false" in block or re.search(r"    needs: \w+\n", block))
                if not re.search(r"    runs-on: ubuntu-24.04\n", block):
                    found[file, name] = re.search(r"    runs-on: (\S+)\n", block)[1]
        self.assertEqual(found, dict.fromkeys([("iphone-testflight.yml", "testflight"), ("native-build.yml", "ios"),
                                               ("native-build.yml", "pictures")], mac_checks.MAC))
        for name in ("iphone-testflight.yml", "native-build.yml"):
            self.assertIn("DEVELOPER_DIR: /Applications/Xcode_27.2.app/Contents/Developer\n", text(name))
            self.assertIn('test "$(xcrun --sdk iphoneos --show-sdk-version)" = 27.2\n', text(name))

    def test_the_checks_are_given_nothing(self):
        whole = text("native-build.yml")
        self.assertNotRegex(whole, r"secrets\.|environment:|vars\.|: write|testflight\.sh|sign\.sh|altool")
        self.assertIn("\npermissions:\n  contents: read\n\n", whole)
        self.assertEqual(re.findall(r"(?m)^    permissions:\n((?:      .*\n)+)", whole), ["      contents: read\n      checks: read\n"])
        self.assertIn(f"    name: {mac_checks.JOB}\n", jobs("native-build.yml")["ios"])
        self.assertIn("needs.plan.outputs.mac == 'true'", jobs("native-build.yml")["ios"])
        self.assertIn("inputs.platform == 'pictures'", jobs("native-build.yml")["pictures"])
        # The archive is made the same way for the store, so a mistake shows before the merge.
        for name in ("native-build.yml", "iphone-testflight.yml"):
            self.assertIn("run: sh apps/native/ios/archive.sh\n", text(name))

    def test_store_keys_reach_only_main_and_only_the_steps_that_need_them(self):
        guide = (ROOT / "docs/engineering/app-builds.md").read_text()
        for name, count in STORES.items():
            whole, found = text(name), jobs(name)
            self.assertEqual(len(found), count)
            self.assertIn("  push:\n    branches: [main]\n", whole)
            self.assertIn("\npermissions:\n  contents: read\n\n", whole)
            self.assertNotRegex(whole, r": write|continue-on-error|self-hosted")
            self.assertIn("  cancel-in-progress: false\n", whole)
            self.assertIn("if: github.event.repository.private == false && github.ref == 'refs/heads/main'\n", found["ready"])
            for block in found.values():
                self.assertEqual("secrets." in block, "    environment: app-stores\n" in block)
                # Keys are set on single steps, never for a whole job, and only ever by their own name.
                self.assertNotIn("secrets.", block.split("    steps:\n")[0])
                for line in re.findall(r".*secrets\..*", block):
                    self.assertRegex(line, r"^          (\w+): \$\{\{ secrets\.\1 \}\}$")
            for key in set(re.findall(r"(?:secrets|vars)\.(\w+)", whole)):
                self.assertIn(f"`{key}`", guide)
        self.assertEqual(set(re.findall(r"secrets\.(\w+)", text("iphone-testflight.yml"))), set(app_release.APPLE))
        self.assertEqual(set(re.findall(r"secrets\.(\w+)", text("android-aab.yml"))), set(app_release.ANDROID))

    def test_nothing_goes_to_review_or_to_google(self):
        uploads = [path.name for path in FOLDER.glob("*.yml") if "testflight.sh" in path.read_text()]
        self.assertEqual(uploads, ["iphone-testflight.yml"])
        # The store keys live in one environment, and no other workflow may name it.
        keyed = {path.name for path in FOLDER.glob("*.yml") if "app-stores" in path.read_text()}
        self.assertEqual(keyed, set(STORES))
        for name in OURS:
            self.assertNotRegex(text(name), r"(?i)submit|fastlane|androidpublisher|appStoreVersions")
        build = jobs("android-aab.yml")["build"]
        self.assertNotIn("sign.sh", build)
        self.assertIn("bundle.py", build)
        self.assertIn("archive: false", jobs("android-aab.yml")["sign"])

    def test_build_numbers_rise_by_themselves(self):
        self.assertIn('"IOS_BUILD=$((100 + GITHUB_RUN_NUMBER)).$GITHUB_RUN_ATTEMPT" >> "$GITHUB_ENV"', text("iphone-testflight.yml"))
        self.assertIn('export ANDROID_BUILD="$((100 + GITHUB_RUN_NUMBER))"', text("android-aab.yml"))

    def test_a_change_to_the_app_starts_its_build_and_a_helper_does_not(self):
        for name, app, helpers in (("iphone-testflight.yml", "ios", {"Pictures.swift", "build.sh", "try-signing.sh"}),
                                   ("android-aab.yml", "android", {"make-upload-key.sh"})):
            wanted = paths(name)
            files = {path.name for path in (ROOT / "apps/native" / app).iterdir() if path.is_file()}
            self.assertLessEqual(helpers, files)
            for file in files:
                self.assertEqual(starts(f"apps/native/{app}/{file}", wanted), file not in helpers, file)
            for file in ("apps/native/store.json", "apps/native/assets/sources.txt", "tools/app_release.py", f".github/workflows/{name}"):
                self.assertTrue(starts(file, wanted), file)
            for file in ("apps/mobile/main.ts", "docs/engineering/app-builds.md", "tests/native/check.py", "package.json"):
                self.assertFalse(starts(file, wanted), file)
        # A pull request is checked for all of it, the helpers and the workflows included.
        checked = paths("native-build.yml")
        for pattern in (*paths("iphone-testflight.yml"), *paths("android-aab.yml"), *mac_checks.INPUTS,
                        ".github/workflows/mac-retry.yml", "tools/mac_checks.py", "codemagic.yaml", "tests/native/check.py"):
            name = pattern.lstrip("!").replace("**", "x")
            self.assertTrue(starts(name if Path(name).suffix or name.endswith("/x") else f"{name}/x", checked), pattern)

    def test_the_retry_can_only_run_jobs_again(self):
        whole = text("mac-retry.yml")
        self.assertIn(f"workflows: [{mac_checks.BUILD}, {mac_checks.TESTFLIGHT}]", whole)
        self.assertIn(f"\nname: {mac_checks.TESTFLIGHT}\n", text("iphone-testflight.yml"))
        self.assertIn(f"\nname: {mac_checks.BUILD}\n", text("native-build.yml"))
        self.assertIn("permissions:\n  actions: write\n  contents: read\n  pull-requests: read\n\n", whole)
        # It holds a token that can start jobs, so it never takes anything from the pull request.
        self.assertNotRegex(whole, r"ref:|secrets\.|id-token|contents: write|head_branch|head\.ref|title")
        self.assertEqual(re.findall(r"\$\{\{ (.*?) \}\}", whole), ["github.token"])

    def test_nothing_ever_revokes_a_certificate(self):
        signing = (ROOT / "tools/apple_signing.py").read_text()
        self.assertEqual(re.findall(r'ask\(f?"(\S+?)", bearer, method="DELETE"', signing), ["profiles/{old['id']}"])
        self.assertNotIn("DELETE", (ROOT / "tools/app_release.py").read_text())


if __name__ == "__main__":
    unittest.main()

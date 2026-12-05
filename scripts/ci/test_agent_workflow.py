"""Unit tests for agent-workflow.py: receipt verification, check refresh, hooks setup, the bash it runs shell scripts with, and `pr` with its public CI window."""

import importlib.util
import io
import json
import os
from pathlib import Path, PureWindowsPath
import subprocess
import tempfile
import unittest
from unittest import mock

SPEC = importlib.util.spec_from_file_location("agent_workflow", Path(__file__).with_name("agent-workflow.py"))
agent_workflow = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(agent_workflow)

HEAD = "a" * 40
BASE = "b" * 40
# U+1F6E1 U+FE0F: the UTF-8 bytes of U+FE0F end in 0x8F, which Windows' cp1252 cannot decode.
SHIELD = chr(0x1F6E1) + chr(0xFE0F)
REPORTS = [{"role": "qa", "reviewer": "qa-agent"}, {"role": "review", "reviewer": "review-agent"}]


class CanonicalRemoteTest(unittest.TestCase):
    def test_accepts_the_canonical_repository_url_in_common_git_formats(self):
        for remote in (
            "https://github.com/piwas-21/besync.git",
            "https://github.com/Piwas-21/BeSync",
            "git@github.com:piwas-21/besync.git",
            "ssh://git@github.com/piwas-21/besync",
            "ssh://git@ssh.github.com:443/piwas-21/besync.git",
        ):
            with self.subTest(remote=remote):
                agent_workflow.verify_remote(remote)

    def test_blocks_other_repositories_and_lookalike_hosts(self):
        for remote in (
            "https://github.com/deprecated-owner/besync.git",
            "https://github.com/piwas-21/besync-mirror.git",
            "https://github.com.example/piwas-21/besync.git",
        ):
            with self.subTest(remote=remote), self.assertRaisesRegex(ValueError, "canonical"):
                agent_workflow.verify_remote(remote)


class Child:
    """A Popen stand-in whose wait() raises the given interrupts before returning the exit code."""

    def __init__(self, code, interrupts=0):
        self.code, self.interrupts, self.waits = code, interrupts, 0

    def wait(self):
        self.waits += 1
        if self.waits <= self.interrupts:
            raise KeyboardInterrupt
        return self.code


class PublicWindowTest(unittest.TestCase):
    def launch(self, child):
        with mock.patch.object(agent_workflow.subprocess, "Popen", return_value=child) as popen, \
                mock.patch("builtins.print") as shown:
            code = agent_workflow.public_window(38, 500)
        self.command = popen.call_args.args[0]
        self.shown = " ".join(str(call.args[0]) for call in shown.call_args_list)
        return code

    def test_runs_the_approved_window_with_the_same_interpreter_and_returns_its_code(self):
        self.assertEqual(self.launch(Child(0)), 0)
        self.assertEqual(self.command, [agent_workflow.sys.executable, "scripts/ci/public-ci.py", "38",
                                        "--publish-approved", "--runs-newer-than", "500"])
        self.assertIn("PR #38 passed", self.shown)

    def test_a_failed_window_gives_its_exit_code(self):
        self.assertEqual(self.launch(Child(1)), 1)
        self.assertIn("failed with exit code 1", self.shown)

    def test_a_signal_killed_window_still_fails(self):
        self.assertEqual(self.launch(Child(-15)), 1)

    def test_ctrl_c_keeps_waiting_so_the_window_can_restore_private(self):
        child = Child(1, interrupts=2)
        self.assertEqual(self.launch(child), 1)
        self.assertEqual(child.waits, 3)
        self.assertIn("restore private visibility", self.shown)


class PrCommandTest(unittest.TestCase):
    def pr(self, listed, flags=()):
        """Run `pr` with every outside effect stubbed; `listed` gives each `gh pr list` answer in turn."""
        answers = iter(listed)
        self.order = []

        def run(*args):
            if args[:2] == ("gh", "api") and "actions/runs?per_page=1" in args[2]:
                self.order.append("floor")
                return "123"
            if args[:3] == ("gh", "pr", "list"):
                return json.dumps([{"number": number, "isCrossRepository": False} for number in next(answers)])
            return {("git", "rev-parse", "HEAD"): HEAD, ("git", "branch", "--show-current"): "fix/x",
                    ("git", "status", "--porcelain"): ""}[args]
        with tempfile.TemporaryDirectory() as folder:
            body = Path(folder, "pr.md")
            body.write_bytes(f"Summary {SHIELD}\n".encode("utf-8"))
            patches = [
                mock.patch.object(agent_workflow, "run", side_effect=run),
                mock.patch.object(agent_workflow, "bash", return_value="/resolved/bash"),
                mock.patch.object(agent_workflow, "bootstrap"),
                mock.patch.object(agent_workflow, "recorded", return_value=({"reports": REPORTS}, BASE)),
                mock.patch.object(agent_workflow, "ref", return_value=HEAD),
                mock.patch.object(agent_workflow.subprocess, "run",
                                  side_effect=lambda command, **_: self.order.append(command[2])),
                mock.patch("sys.argv", ["agent-workflow.py", "pr", "--title", "T", "--body-file", str(body), *flags]),
            ]
            for item in patches:
                item.start()
            self.addCleanup(mock.patch.stopall)
            self.window = mock.patch.object(agent_workflow, "public_window", return_value=7).start()
            try:
                return agent_workflow.main()
            finally:
                self.calls = agent_workflow.subprocess.run.call_args_list
                commands = [call.args[0] for call in self.calls]
                self.gh = [command for command in commands if command[0] == "gh"]
                self.scripts = [command for command in commands if command[0] != "gh"]

    def test_a_new_pr_opens_the_public_window_and_returns_its_result(self):
        self.assertEqual(self.pr([[], [41]]), 7)
        self.assertEqual(self.gh[0][:3], ["gh", "pr", "create"])
        self.window.assert_called_once_with(41, 123)
        self.assertEqual(self.order[-2:], ["floor", "create"])

    def test_an_updated_pr_opens_the_public_window_for_that_pr(self):
        self.assertEqual(self.pr([[38]]), 7)
        self.assertEqual(self.gh[0][:4], ["gh", "pr", "edit", "38"])
        self.window.assert_called_once_with(38, 123)
        self.assertEqual(self.order[-2:], ["floor", "edit"])

    def test_the_body_file_is_read_and_sent_as_utf8(self):
        self.pr([[38]])
        sent = next(call.kwargs for call in self.calls if call.args[0][:3] == ["gh", "pr", "edit"])
        self.assertEqual(sent["encoding"], "utf-8")
        self.assertTrue(sent["input"].startswith(f"Summary {SHIELD}\n\n<!-- besync-agent-review:v1 "))

    def test_the_branch_check_runs_through_the_resolved_bash(self):
        self.pr([[38]])
        self.assertEqual(self.scripts, [["/resolved/bash", "scripts/ci/check-branch.sh", "fix/x", "develop",
                                         agent_workflow.REPO, agent_workflow.REPO]])

    def test_the_opt_out_only_creates_or_updates_the_pr(self):
        self.assertEqual(self.pr([[]], flags=["--no-public-ci"]), 0)
        self.assertEqual(self.gh[0][:3], ["gh", "pr", "create"])
        self.assertNotIn("floor", self.order)
        self.window.assert_not_called()

    def test_no_window_when_the_created_pr_cannot_be_found(self):
        with self.assertRaisesRegex(ValueError, "Could not find the PR"):
            self.pr([[], []])
        self.window.assert_not_called()

    def test_ambiguous_prs_stop_before_any_change(self):
        with self.assertRaisesRegex(ValueError, "Multiple matching PRs"):
            self.pr([[38, 39]])
        self.assertEqual(self.gh, [])
        self.window.assert_not_called()


GIT = r"C:\Program Files\Git"
EXEC_PATH = "C:/Program Files/Git/mingw64/libexec/git-core"
WSL = r"C:\Windows\System32\bash.exe"


def under(root, *parts):
    """A Windows path below `root`, written the way PureWindowsPath prints it."""
    return str(PureWindowsPath(root, *parts))


class BashTest(unittest.TestCase):
    """Resolve bash with mocks only, so these cases behave the same on Windows and POSIX hosts."""

    def resolve(self, existing, windows=True, exec_path=EXEC_PATH, git=under(GIT, "cmd", "git.exe")):
        """bash() where only the files in `existing` exist; `which` offers WSL's bash for anything but git."""
        self.checked = []

        def isfile(path):
            self.checked.append(str(path))
            return str(path) in existing
        with mock.patch.object(agent_workflow, "WINDOWS", windows), \
                mock.patch.object(agent_workflow, "run", return_value=exec_path) as run, \
                mock.patch.object(agent_workflow.shutil, "which", side_effect=lambda name: git if name == "git" else WSL), \
                mock.patch.object(agent_workflow.os.path, "isfile", side_effect=isfile):
            try:
                return agent_workflow.bash()
            finally:
                self.run = run

    def test_windows_uses_git_for_windows_bash_found_from_the_exec_path(self):
        bash = under(GIT, "bin", "bash.exe")
        self.assertEqual(self.resolve({bash, WSL}), bash)
        self.run.assert_called_once_with("git", "--exec-path")

    def test_windows_accepts_the_usr_bin_layout(self):
        bash = under(GIT, "usr", "bin", "bash.exe")
        self.assertEqual(self.resolve({bash}), bash)

    def test_windows_arm_layout_resolves_the_same_git_root(self):
        bash = under(GIT, "bin", "bash.exe")
        self.assertEqual(self.resolve({bash}, exec_path="C:/Program Files/Git/clangarm64/libexec/git-core"), bash)

    def test_windows_falls_back_to_the_git_executable_location(self):
        portable = r"D:\Tools\PortableGit"
        bash = under(portable, "bin", "bash.exe")
        self.assertEqual(self.resolve({bash}, exec_path="", git=under(portable, "cmd", "git.exe")), bash)

    def test_windows_never_returns_wsl_bash(self):
        with self.assertRaisesRegex(ValueError, "Git for Windows' bash.exe was not found"):
            self.resolve({WSL})
        self.assertNotIn(WSL, self.checked)

    def test_windows_without_git_bash_blocks_with_guidance(self):
        with self.assertRaisesRegex(ValueError, "Install Git for Windows"):
            self.resolve(set(), git=None)

    def test_posix_keeps_bash_from_path(self):
        self.assertEqual(self.resolve(set(), windows=False), "bash")
        self.run.assert_not_called()
        self.assertEqual(self.checked, [])


class NewestRunIdTest(unittest.TestCase):
    def test_reads_the_repository_wide_newest_run_id(self):
        with mock.patch.object(agent_workflow, "run", return_value="4321") as run:
            self.assertEqual(agent_workflow.newest_run_id(), 4321)
        self.assertIn(f"repos/{agent_workflow.REPO}/actions/runs?per_page=1", run.call_args.args)

    def test_an_empty_answer_means_no_runs_yet(self):
        with mock.patch.object(agent_workflow, "run", return_value=""):
            self.assertEqual(agent_workflow.newest_run_id(), 0)


def body(head=HEAD, base=BASE, reports=None):
    reports = reports or {"qa": "1" * 64, "review": "2" * 64}
    marker = json.dumps({"head": head, "base": base, "reports": reports}, separators=(",", ":"))
    return f"Summary\n\n<!-- besync-agent-review:v1 {marker} -->\n"


def pull(head, text):
    return json.dumps({"head": {"sha": head}, "body": text})


class VerifyMarkerTest(unittest.TestCase):
    def test_accepts_current_receipt(self):
        agent_workflow.verify_marker(body(), HEAD, BASE)

    def test_rejects_stale_head(self):
        with self.assertRaisesRegex(ValueError, "stale"):
            agent_workflow.verify_marker(body(head="c" * 40), HEAD, BASE)

    def test_rejects_stale_base(self):
        with self.assertRaisesRegex(ValueError, "stale"):
            agent_workflow.verify_marker(body(base="c" * 40), HEAD, BASE)

    def test_rejects_missing_or_duplicate_marker(self):
        with self.assertRaisesRegex(ValueError, "Missing or ambiguous"):
            agent_workflow.verify_marker("no receipt", HEAD, BASE)
        with self.assertRaisesRegex(ValueError, "Missing or ambiguous"):
            agent_workflow.verify_marker(body() + body(), HEAD, BASE)

    def test_rejects_identical_report_hashes(self):
        with self.assertRaisesRegex(ValueError, "separate"):
            agent_workflow.verify_marker(body(reports={"qa": "1" * 64, "review": "1" * 64}), HEAD, BASE)


class LiveBodyTest(unittest.TestCase):
    def test_reads_current_body_not_event_payload(self):
        with mock.patch.object(agent_workflow, "run", return_value=pull(HEAD, body())) as run:
            self.assertEqual(agent_workflow.live_body(7, HEAD), body())
        self.assertIn("repos/piwas-21/besync/pulls/7", run.call_args.args)

    def test_empty_body_has_no_receipt(self):
        with mock.patch.object(agent_workflow, "run", return_value=pull(HEAD, None)):
            text = agent_workflow.live_body(7, HEAD)
        with self.assertRaises(ValueError):
            agent_workflow.verify_marker(text, HEAD, BASE)

    def test_rejects_when_head_moved(self):
        with mock.patch.object(agent_workflow, "run", return_value=pull("d" * 40, body())):
            with self.assertRaisesRegex(ValueError, "head moved"):
                agent_workflow.live_body(7, HEAD)


class MainWiringTest(unittest.TestCase):
    def test_verify_body_with_pr_uses_the_live_body(self):
        argv = ["agent-workflow.py", "verify-body", "--pr", "7", HEAD, BASE]
        with mock.patch.object(agent_workflow.sys, "argv", argv), \
                mock.patch.object(agent_workflow, "run", return_value=pull(HEAD, body())):
            agent_workflow.main()
        with mock.patch.object(agent_workflow.sys, "argv", argv), \
                mock.patch.object(agent_workflow, "run", return_value=pull(HEAD, "no receipt")):
            with self.assertRaises(ValueError):
                agent_workflow.main()


class VerifyBodyStdinTest(unittest.TestCase):
    def test_reads_the_piped_body_as_utf8_whatever_the_system_code_page(self):
        # Windows wraps a piped stdin in its ANSI code page; 0x8F, in the shield emoji's UTF-8 bytes, is not in cp1252.
        text = "\U0001f6e1\ufe0f \u201cquoted\u201d " + body()
        piped = io.TextIOWrapper(io.BytesIO(text.encode("utf-8")), encoding="cp1252", errors="surrogateescape")
        argv = ["agent-workflow.py", "verify-body", HEAD, BASE]
        with mock.patch.object(agent_workflow.sys, "argv", argv), \
                mock.patch.object(agent_workflow.sys, "stdin", piped), \
                mock.patch.object(agent_workflow, "verify_marker") as verify:
            agent_workflow.main()
        verify.assert_called_once_with(text, HEAD, BASE)


class HooksPathTest(unittest.TestCase):
    """`bootstrap` against real repositories: a main checkout, a linked worktree and an isolated Git config."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()
        self.global_config = self.root / "global.gitconfig"
        self.global_config.write_text("[user]\n\tname = t\n\temail = t@example.invalid\n", encoding="utf-8")
        environment = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
        environment.update(GIT_CONFIG_GLOBAL=str(self.global_config), GIT_CONFIG_NOSYSTEM="1")
        patched = mock.patch.dict(os.environ, environment, clear=True)
        patched.start()
        self.addCleanup(patched.stop)
        self.main, self.linked = self.root / "main", self.root / "linked"
        self.git(self.root, "init", "-q", str(self.main))
        self.git(self.main, "remote", "add", "origin", "https://github.com/piwas-21/besync.git")
        (self.main / ".githooks").mkdir()
        for name in ("pre-commit", "pre-push"):
            (self.main / ".githooks" / name).write_bytes(b"#!/bin/sh\n")
            (self.main / ".githooks" / name).chmod(0o755)
        self.git(self.main, "add", ".githooks")
        self.git(self.main, "update-index", "--chmod=+x", ".githooks/pre-commit", ".githooks/pre-push")
        self.git(self.main, "commit", "-qm", "hooks")
        self.git(self.main, "config", "extensions.worktreeConfig", "true")
        self.git(self.main, "config", "core.hooksPath", ".githooks")
        self.git(self.main, "worktree", "add", "-q", "--detach", str(self.linked))
        self.addCleanup(os.chdir, os.getcwd())
        os.chdir(self.linked)

    def git(self, folder, *args):
        return subprocess.check_output(["git", "-C", str(folder), *args], encoding="utf-8").strip()

    def bootstrap(self):
        real = subprocess.run

        def run(args, **options):
            return mock.Mock(returncode=0) if args[0] == "gh" else real(args, **options)
        with mock.patch.object(agent_workflow.shutil, "which", return_value="tool"), \
                mock.patch.object(agent_workflow.subprocess, "run", side_effect=run), mock.patch("builtins.print"):
            agent_workflow.bootstrap()

    def settings(self):
        return self.git(self.linked, "config", "--show-scope", "--get-all", "core.hooksPath").splitlines()

    def test_bootstrap_blocks_a_stale_fetch_url(self):
        self.git(self.main, "remote", "set-url", "origin", "https://github.com/deprecated-owner/besync.git")
        with self.assertRaisesRegex(ValueError, "canonical"):
            self.bootstrap()

    def test_bootstrap_checks_every_push_url(self):
        self.git(self.main, "remote", "set-url", "--push", "origin", "https://github.com/piwas-21/besync.git")
        self.git(self.main, "remote", "set-url", "--add", "--push", "origin", "git@github.com:deprecated-owner/besync.git")
        with self.assertRaisesRegex(ValueError, "canonical"):
            self.bootstrap()

    def assert_blocked_and_untouched(self):
        before = self.settings()
        with self.assertRaisesRegex(ValueError, "manual integration"):
            self.bootstrap()
        self.assertEqual(self.settings(), before)

    def test_a_worktree_override_to_the_main_checkout_hooks_is_restored(self):
        self.git(self.linked, "config", "--worktree", "core.hooksPath", str(self.main / ".githooks"))
        self.bootstrap()
        self.assertEqual(self.settings(), ["local\t.githooks", "worktree\t.githooks"])

    def test_a_worktree_override_to_its_own_hooks_is_restored(self):
        self.git(self.linked, "config", "--worktree", "core.hooksPath", str(self.linked / ".githooks"))
        self.bootstrap()
        self.assertEqual(self.settings(), ["local\t.githooks", "worktree\t.githooks"])

    def test_a_rewritten_shared_config_is_restored(self):
        self.git(self.linked, "config", "core.hooksPath", str(self.main / ".githooks"))
        self.bootstrap()
        self.assertEqual(self.settings(), ["local\t.githooks"])

    def test_both_rewrites_together_are_restored(self):
        for scope in ("--local", "--worktree"):
            self.git(self.linked, "config", scope, "core.hooksPath", str(self.main / ".githooks"))
        self.bootstrap()
        self.assertEqual(self.settings(), ["local\t.githooks", "worktree\t.githooks"])

    def test_an_unset_path_is_configured(self):
        self.git(self.main, "config", "--unset", "core.hooksPath")
        self.bootstrap()
        self.assertEqual(self.settings(), ["local\t.githooks"])

    def test_foreign_paths_stay_blocked(self):
        other = self.root / "other" / ".githooks"
        for value in (str(other), str(self.main / ".husky"), str(self.main / ".git" / "hooks"), ".husky",
                      "../main/.githooks"):
            with self.subTest(value=value):
                self.git(self.linked, "config", "--worktree", "core.hooksPath", value)
                self.assert_blocked_and_untouched()

    def test_one_foreign_value_blocks_the_repair_of_the_others(self):
        self.git(self.linked, "config", "--local", "core.hooksPath", str(self.root / "foreign"))
        self.git(self.linked, "config", "--worktree", "core.hooksPath", str(self.main / ".githooks"))
        self.assert_blocked_and_untouched()

    def test_a_global_setting_is_not_repaired(self):
        with self.global_config.open("a", encoding="utf-8") as stream:
            stream.write(f"[core]\n\thooksPath = {(self.main / '.githooks').as_posix()}\n")
        self.assert_blocked_and_untouched()


if __name__ == "__main__":
    unittest.main()

"""CI installs Python packages only from hash locks, so each lock must still match the pins it was compiled from."""

from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[2]
SERVICE = ROOT / "services" / "ai-service"
LOCKS = {
    SERVICE / "requirements-ci.lock": (SERVICE / "requirements.txt", SERVICE / "requirements-ci.in"),
    ROOT / "scripts" / "ci" / "requirements-audit.lock": (ROOT / "scripts" / "ci" / "requirements-audit.in",),
}
PIN = re.compile(r"^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?==([^\s;\\]+)", re.MULTILINE)


def pins(path):
    text = path.read_text(encoding="utf-8")
    return {re.sub(r"[._-]+", "-", name).lower(): version for name, version in PIN.findall(text)}


class PythonLockTest(unittest.TestCase):
    def test_each_lock_contains_every_direct_pin_at_the_same_version(self):
        for lock, sources in LOCKS.items():
            locked = pins(lock)
            for source in sources:
                direct = pins(source)
                self.assertTrue(direct, source)
                for name, version in direct.items():
                    with self.subTest(lock=lock.name, package=name):
                        self.assertEqual(locked.get(name), version, f"recompile {lock.name}")

    def test_every_locked_package_has_a_hash(self):
        for lock in LOCKS:
            blocks = re.split(r"\n(?=[A-Za-z0-9])", lock.read_text(encoding="utf-8"))
            entries = [block for block in blocks if PIN.match(block)]
            with self.subTest(lock=lock.name):
                self.assertEqual(len(entries), len(pins(lock)))
                self.assertEqual([block.split()[0] for block in entries if "--hash=sha256:" not in block], [])


if __name__ == "__main__":
    unittest.main()

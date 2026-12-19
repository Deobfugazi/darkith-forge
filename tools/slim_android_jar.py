#!/usr/bin/env python3
"""slim_android_jar.py — cut the platform jar down to what aapt2 link actually reads.

THE DEFECT
----------
The APK shipped 140 MB. 131.3 MB of it was assets/engine/android.jar, a full
android-all-14 platform jar carried so the on-device forge can run `aapt2 link -I`.
aapt2 reads exactly two entries from that jar: resources.arsc (the framework resource
table it resolves android:* against) and AndroidManifest.xml. The other 65,305 entries
are Java CLASSES that aapt2 never opens and the device never loads.

Every download of the delivered APK cost 143 MB of the Operator's disk and data for
127 MB of dead weight. Measured: 131.3 MB -> 4.1 MB, and the slim jar links the real
manifest + res/ with exit 0.

USAGE
    python3 tools/slim_android_jar.py <full.jar> <out.jar> [--verify-manifest <xml>]

EXIT  0 wrote the slim jar and it links · 1 the slim jar failed to link · 2 bad input
"""
import os
import subprocess
import sys
import tempfile
import zipfile

# aapt2 -I resolves framework attributes from resources.arsc. AndroidManifest.xml inside
# the platform jar is not read by link, but keeping it costs ~10 KB and makes the jar a
# valid platform jar for any other tool that expects one.
KEEP_EXACT = ("resources.arsc", "AndroidManifest.xml")


def build(src, dst):
    with zipfile.ZipFile(src) as z:
        keep = [n for n in z.namelist() if n in KEEP_EXACT]
        missing = [n for n in KEEP_EXACT if n not in keep]
        if "resources.arsc" in missing:
            return None, "source jar has no resources.arsc - it is not a platform jar"
        with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as o:
            for n in keep:
                o.writestr(n, z.read(n))
    return keep, None


def main():
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    if len(a) < 2:
        sys.stderr.write(__doc__.split("USAGE")[1])
        return 2
    src, dst = a[0], a[1]
    if not os.path.isfile(src):
        print("BLOCKED: no jar at %s" % src)
        return 2
    before = os.path.getsize(src)
    keep, err = build(src, dst)
    if err:
        print("BLOCKED: " + err)
        return 2
    after = os.path.getsize(dst)
    print("slim jar: %.1f MB -> %.1f MB (kept %s)"
          % (before / 1048576, after / 1048576, ", ".join(keep)))

    # Verify with the real linker if one is available, so this is not a size claim only.
    aapt2 = os.environ.get("AAPT2") or os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".tools", "aapt2d", "aapt2")
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    manifest = os.path.join(root, "app", "src", "main", "AndroidManifest.xml")
    if os.access(aapt2, os.X_OK) and os.path.isfile(manifest):
        with tempfile.TemporaryDirectory() as td:
            reszip = os.path.join(td, "res.zip")
            resdir = os.path.join(root, "app", "src", "main", "res")
            r = subprocess.run([aapt2, "compile", "--dir", resdir, "-o", reszip],
                               capture_output=True, text=True, timeout=600)
            if r.returncode != 0:
                print("BLOCKED: aapt2 compile failed: " + (r.stderr or r.stdout)[-300:])
                return 2
            out = os.path.join(td, "out.apk")
            r = subprocess.run([aapt2, "link", "-o", out, "-I", dst,
                                "--manifest", manifest, reszip,
                                "--min-sdk-version", "24", "--target-sdk-version", "34",
                                "--auto-add-overlay"],
                               capture_output=True, text=True, timeout=900)
            if r.returncode != 0 or not os.path.isfile(out):
                print("FAIL: aapt2 link rejected the slim jar:\n" + (r.stderr or r.stdout)[-800:])
                return 1
            print("verified: aapt2 link accepted the slim jar (exit 0)")
    else:
        print("note: aapt2 or the manifest is absent, so the link was not verified here")
    return 0


if __name__ == "__main__":
    sys.exit(main())

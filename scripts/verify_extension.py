"""
Static & structural verification suite for the Anchor WebExtension.
Checks manifests, file references, ES module imports/exports, classic content script rules,
HTML/JS ID bindings, message routing, and .xpi packaging integrity.
"""
import json
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
errors = []


def err(msg):
    errors.append(msg)
    print(f"FAIL: {msg}")


def ok(msg):
    print(f"PASS: {msg}")


def check_manifests():
    for name in ("manifest.json", "manifest.safari.json"):
        path = os.path.join(ROOT, name)
        if not os.path.isfile(path):
            err(f"Missing {name}")
            continue
        with open(path, "r", encoding="utf-8") as f:
            m = json.load(f)

        # Verify all referenced paths exist
        paths_to_check = []
        paths_to_check.extend(m.get("icons", {}).values())
        if "action" in m:
            if "default_popup" in m["action"]:
                paths_to_check.append(m["action"]["default_popup"])
            paths_to_check.extend(m["action"].get("default_icon", {}).values())
        if "options_ui" in m and "page" in m["options_ui"]:
            paths_to_check.append(m["options_ui"]["page"])
        bg = m.get("background", {})
        if "service_worker" in bg:
            paths_to_check.append(bg["service_worker"])
        paths_to_check.extend(bg.get("scripts", []))
        for cs in m.get("content_scripts", []):
            paths_to_check.extend(cs.get("js", []))
            paths_to_check.extend(cs.get("css", []))

        for rel in paths_to_check:
            full = os.path.join(ROOT, rel)
            if not os.path.isfile(full):
                err(f"{name} references missing file: {rel}")

        ok(f"{name} valid JSON and all {len(paths_to_check)} referenced files exist")


def check_content_scripts_classic():
    for rel in ("src/content/overlay.js", "src/content/content.js"):
        with open(os.path.join(ROOT, rel), "r", encoding="utf-8") as f:
            src = f.read()
        if re.search(r"^\s*(import|export)\s+", src, re.MULTILINE):
            err(f"Content script {rel} uses top-level ES import/export (incompatible with classic content scripts)")
        else:
            ok(f"{rel} is valid classic script (no top-level import/export)")


def check_es_module_imports():
    js_files = []
    for dp, _, fns in os.walk(os.path.join(ROOT, "src")):
        for fn in fns:
            if fn.endswith(".js"):
                js_files.append(os.path.join(dp, fn))

    exports_map = {}
    for fp in js_files:
        with open(fp, "r", encoding="utf-8") as f:
            src = f.read()
        exported = set(re.findall(r"export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)", src))
        exports_map[os.path.normpath(fp)] = exported

    import_count = 0
    for fp in js_files:
        with open(fp, "r", encoding="utf-8") as f:
            src = f.read()
        for match in re.finditer(r"import\s+\{([^}]+)\}\s+from\s+[\"']([^\"']+)[\"']", src):
            import_count += 1
            names = [n.strip().split(" as ")[0].strip() for n in match.group(1).split(",") if n.strip()]
            rel_target = match.group(2)
            target = os.path.normpath(os.path.join(os.path.dirname(fp), rel_target))
            if not os.path.isfile(target):
                err(f"{os.path.relpath(fp, ROOT)} imports missing file: {rel_target}")
                continue
            target_exports = exports_map.get(target, set())
            for sym in names:
                if sym not in target_exports:
                    err(f"{os.path.relpath(fp, ROOT)} imports missing symbol '{sym}' from {rel_target}")

    ok(f"Verified {import_count} ES module import blocks across {len(js_files)} JS files")


def check_html_js_ids():
    pairs = [
        ("src/popup/popup.html", "src/popup/popup.js"),
        ("src/dashboard/dashboard.html", "src/dashboard/dashboard.js"),
    ]
    for html_rel, js_rel in pairs:
        with open(os.path.join(ROOT, html_rel), "r", encoding="utf-8") as f:
            html = f.read()
        with open(os.path.join(ROOT, js_rel), "r", encoding="utf-8") as f:
            js = f.read()
        html_ids = set(re.findall(r'id="([^"]+)"', html))
        js_ids = set(re.findall(r'\$\("([^"]+)"\)', js))
        missing = js_ids - html_ids
        if missing:
            err(f"{js_rel} references missing HTML IDs in {html_rel}: {sorted(missing)}")
        else:
            ok(f"{js_rel} <-> {html_rel}: all {len(js_ids)} element IDs matched")


def check_message_types():
    with open(os.path.join(ROOT, "src/background/background.js"), "r", encoding="utf-8") as f:
        bg_src = f.read()
    with open(os.path.join(ROOT, "src/content/content.js"), "r", encoding="utf-8") as f:
        ct_src = f.read()

    handled_bg = set(re.findall(r'case\s+"([A-Z0-9_]+)"\s*:', bg_src))
    handled_ct = set(re.findall(r'msg\?\.type\s*===\s*"([A-Z0-9_]+)"', ct_src))
    all_handled = handled_bg | handled_ct

    sent_types = set()
    for dp, _, fns in os.walk(os.path.join(ROOT, "src")):
        for fn in fns:
            if not fn.endswith(".js"):
                continue
            with open(os.path.join(dp, fn), "r", encoding="utf-8") as f:
                s = f.read()
            for t in re.findall(r'type:\s*"([A-Z0-9_]+)"', s):
                sent_types.add(t)

    unhandled = sent_types - all_handled
    if unhandled:
        err(f"Unhandled message types found: {sorted(unhandled)}")
    else:
        ok(f"All {len(sent_types)} runtime message types have handlers")


def check_xpi():
    xpi = os.path.join(ROOT, "dist", "anchor-zen-firefox.xpi")
    if not os.path.isfile(xpi):
        err("Missing dist/anchor-zen-firefox.xpi")
        return
    with zipfile.ZipFile(xpi, "r") as zf:
        names = set(zf.namelist())
        for req in ("manifest.json", "icons/icon-48.png", "src/background/background.js", "src/content/content.js"):
            if req not in names:
                err(f"XPI missing {req}")
        ok(f"XPI archive verified ({len(names)} files)")


def main():
    check_manifests()
    check_content_scripts_classic()
    check_es_module_imports()
    check_html_js_ids()
    check_message_types()
    check_xpi()

    if errors:
        print(f"\nVerification FAILED with {len(errors)} error(s).")
        sys.exit(1)
    print("\nAll Anchor extension verification checks PASSED!")


if __name__ == "__main__":
    main()

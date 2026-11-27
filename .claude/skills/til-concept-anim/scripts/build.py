#!/usr/bin/env python3
import sys, json, re
from pathlib import Path

def build(scene_dir, out_html):
    scene_path = Path(scene_dir)
    if not scene_path.exists():
        print(f"ERROR: {scene_dir} not found", file=sys.stderr)
        return False

    # Load JSON
    meta_file = scene_path / "meta.json"
    if not meta_file.exists():
        print(f"ERROR: {meta_file} not found", file=sys.stderr)
        return False

    with open(meta_file) as f:
        meta = json.load(f)

    # Load map.html
    map_file = scene_path / "map.html"
    map_rows = ""
    if map_file.exists():
        with open(map_file) as f:
            map_rows = f.read()

    # Load scene.js
    scene_file = scene_path / "scene.js"
    if not scene_file.exists():
        print(f"ERROR: {scene_file} not found", file=sys.stderr)
        return False

    with open(scene_file) as f:
        scene_js = f.read()

    # Load template
    template_file = Path(__file__).parent.parent / "templates" / "concept.html"
    with open(template_file) as f:
        template = f.read()

    # Replace placeholders
    html = template
    html = html.replace("__TITLE__", meta.get("title", "TIL Concept Animation"))
    html = html.replace("__LEAD__", meta.get("lead", ""))
    html = html.replace("__VIEWBOX__", meta.get("viewBox", "0 0 1200 640"))
    html = html.replace("/*__SCENE__*/", scene_js)
    html = html.replace("<!--__MAP_ROWS__-->", map_rows)

    # Write output
    out_path = Path(out_html)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "w") as f:
        f.write(html)

    print(f"OK  {out_html}  ({len(html):,} bytes)")
    return True

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: build.py <scene_dir> <out.html>", file=sys.stderr)
        sys.exit(1)

    if not build(sys.argv[1], sys.argv[2]):
        sys.exit(1)

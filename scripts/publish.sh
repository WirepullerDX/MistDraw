#!/usr/bin/env bash
# Run from a clean main checkout. Keep the hosting configuration on esa-pages.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
[[ $(git branch --show-current) == main && -z $(git status --porcelain) ]] ||
  { echo "Use a clean main checkout." >&2; exit 1; }
git fetch origin refs/heads/main:refs/remotes/origin/main refs/heads/esa-pages:refs/remotes/origin/esa-pages
[[ $(git rev-parse HEAD) == $(git rev-parse origin/main) ]] ||
  { echo "Only the current origin/main can be published." >&2; exit 1; }
stage=$(mktemp -d)
trap 'git worktree remove --force "$stage"' EXIT
git worktree add --detach "$stage" origin/esa-pages
test -f "$stage/esa.jsonc"
git -C "$stage" rm -qr public
mkdir "$stage/public"
git archive HEAD assets styles.css | tar -x -C "$stage/public"
# Keep deployed URLs stable for visitors with a cached index.html.
python3 - "$stage/public" <<'PY'
from pathlib import Path
import re, shutil, sys
out = Path(sys.argv[1])
html = Path("index.html").read_text()
sources = re.findall(r'<script src="(src/[^"]+\.js)">', html)
if not sources or set(sources) != {p.as_posix() for p in Path("src").rglob("*.js")}:
    sys.exit("Check script references in index.html")
for src in sources:
    dest = out / Path(src).name
    if dest.exists():
        sys.exit(f"Duplicate script name: {dest.name}")
    shutil.copyfile(src, dest)
    html = html.replace(f'src="{src}"', f'src="{dest.name}"')
(out / "index.html").write_text(html)
PY
git -C "$stage" add -- public
if git -C "$stage" diff --cached --quiet; then
  echo "Published files are already up to date."
  exit 0
fi
git -C "$stage" diff --cached --stat
if [[ ${1:-} == --push ]]; then
  git -C "$stage" commit -m "Publish $(git rev-parse --short HEAD) from main"
  git -C "$stage" push origin HEAD:refs/heads/esa-pages
fi

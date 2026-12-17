#!/usr/bin/env bash
# Schaufensterpuppen-Anprobe neu erzeugen (siehe lib/anprobe.ts, docs/THEMEN-VORLAGEN.md Nr. 7).
# Braucht: python3 mit numpy, scipy, trimesh (venv), node (Repo-node_modules).
#   ANPROBE_PY=/pfad/zum/venv/bin/python bash scripts/anprobe/baue.sh
# Körper: MakeHuman (CC0 1.0), wird von GitHub geladen. Schwerer Job → über `schwer` starten.
set -euo pipefail
R="$(cd "$(dirname "$0")/../.." && pwd)"; H="$R/scripts/anprobe"
PY="${ANPROBE_PY:-python3}"; A="${ANPROBE_ARBEIT:-$(mktemp -d)}"; Z="$R/public/models/anprobe"
mkdir -p "$A/mh" "$Z"
Q=https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data
[ -f "$A/mh/base.obj" ] || curl -sfL -o "$A/mh/base.obj" "$Q/3dobjs/base.obj"
for t in caucasian-male-young caucasian-female-young caucasian-male-child caucasian-female-child; do
  [ -f "$A/mh/$t.target" ] || curl -sfL -o "$A/mh/$t.target" "$Q/targets/macrodetails/$t.target"; done
cd "$R"
for s in $("$PY" -I -c "import sys; sys.path.insert(0,'$H'); from plan import PLAN; print(' '.join(sorted({x for v in PLAN.values() for x in v})))"); do
  node "$H/glb-dump.mjs" "public/models/sku/$s-v1.glb" "$A/g$s.json"; done
(cd "$A" && "$PY" -I "$H/export.py" "$A/mh" "$A")
for f in "$A"/puppe-*.glb; do node "$H/puppe-glb.mjs" "$f" "$Z/$(basename "$f")"; done
for n in "$A"/kleid-*.npy; do p=$(basename "$n" .npy); p=${p#kleid-}; s=${p%%-*}
  node "$H/kleid-glb.mjs" "public/models/sku/$s-v1.glb" "$n" "$Z/$p.glb" "$A/boden-$p.npy"
  cp "$A/passung-$p.json" "$Z/$p.json"; done
ls -la "$Z"

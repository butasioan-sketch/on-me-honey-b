# Schaufensterpuppen-Anprobe

Erzeugt `public/models/anprobe/` (Puppen je Figur, angelegte Kleidungsstücke, Verdeckt-Masken).
Beschreibung und Regeln: `docs/THEMEN-VORLAGEN.md` Nr. 7, Laufzeit: `lib/anprobe.ts`.

```bash
python3 -m venv /tmp/anprobe-venv && /tmp/anprobe-venv/bin/pip install numpy scipy trimesh
SCHWER_AGENT=… ANPROBE_PY=/tmp/anprobe-venv/bin/python schwer bash scripts/anprobe/baue.sh
```

Neue Paare: `plan.py` (Python) **und** `ANPROBE` in `lib/anprobe.ts` ergänzen.
Körper: MakeHuman (https://github.com/makehumancommunity/makehuman, Assets CC0 1.0).

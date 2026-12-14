#!/usr/bin/env python3
"""Génère src/themes/ice-futur.css : préfixe chaque règle de tools/glass.src.css par body[data-theme="ice-futur"], puis ajoute tools/ice.raw.css tel quel."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
src = (root / "tools/glass.src.css").read_text()
P = 'html body[data-theme]'
out = ["/* EduCLoud_CM · Thème « Ice Néon » (verre givré, bleu glacier, néons) — GÉNÉRÉ par tools/gen_glass.py ; design uniquement */"]
for m in re.finditer(r'([^{}]+)\{([^{}]*)\}', re.sub(r'/\*.*?\*/', '', src, flags=re.S)):
    sels = [s.strip() for s in m.group(1).split(',') if s.strip()]
    out.append(',\n'.join((s.replace(':root-body', P) if s.startswith(':root-body') else P + ' ' + s) for s in sels) + '{' + m.group(2).strip() + '}')
out.append((root / "tools/ice.raw.css").read_text())
(root / "src/themes/ice-futur.css").write_text('\n'.join(out) + '\n')

#!/usr/bin/env python3
# Ontwikkelhulp (RC2): zet een gerichte lijst Nederlandse teksten om naar _t('…') in één bestand.
#   python3 tools/i18n/force.py <bestand.js> <lijst.json>   (lijst: ["tekst", …])
# Vervangt 'tekst' / "tekst" door _t('tekst') en >tekst< in templates door >${_t('tekst')}<.
import json, os, re, sys
p, lst = sys.argv[1], json.load(open(sys.argv[2]))
s = open(p, encoding='utf-8').read(); n = 0
esc = lambda x: x.replace('\\', '\\\\').replace("'", "\\'")
for t in lst:
    e = esc(t)
    for q in ("'" + e + "'", '"' + t + '"'):
        k = s.count(q); s = s.replace(q, "_t('" + e + "')"); n += k
    # alleen binnen template-literals (backticks); in '…'-strings wordt het ' + _t('…') + '
    s2 = re.sub(r"'(<[^'`\n]*?>)(\s*)" + re.escape(t) + r"(\s*)(<[^'`\n]*?)'", lambda m: "'" + m.group(1) + m.group(2) + "' + _t('" + e + "') + '" + m.group(3) + m.group(4) + "'", s)
    s2 = re.sub(r'>(\s*)' + re.escape(t) + r'(\s*)<', lambda m: '>' + m.group(1) + "${_t('" + e + "')}" + m.group(2) + '<', s2)
    if s2 != s: n += 1; s = s2
s = s.replace("_t(_t('", "_t('").replace("'))", "')") if "_t(_t('" in s else s
if '_t(' in s and not re.search(r"import \{[^}]*\b_t\b[^}]*\} from '[^']*i18n\.js'", s):
    m = re.search(r"import \{([^}]*)\} from '([^']*core/i18n\.js|\./i18n\.js)';", s)
    if m: s = s[:m.start(1)] + m.group(1).rstrip() + ', _t ' + s[m.end(1):]
    else:
        rel = os.path.relpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'core', 'i18n.js'), os.path.dirname(os.path.abspath(p)))
        rel = rel if rel.startswith('.') else './' + rel
        s = f"import {{ _t }} from '{rel}';\n" + s
open(p, 'w', encoding='utf-8').write(s); print(p, n)

#!/usr/bin/env python3
# RC2 Language Engine 3.0 – ontwikkelhulp: zet Nederlandse interfaceteksten in een JS-bestand om naar _t('…').
# Gebruik: python3 tools/i18n/autowrap.py <bestand.js> [--dry]   → schrijft het bestand en print de nieuwe bronteksten (JSON)
# Werkt met een eenvoudige JS-tokenizer (code / '…' / "…" / `…${}…` / commentaar / regex), zodat tekst in templates
# anders omgezet wordt dan tekst in gewone strings. Regels met /* i18n-ok */ blijven ongemoeid.
import re, sys, json

WORD = re.compile(r"[A-Za-zÀ-ÿ]{3,}")
SKIP_TXT = re.compile(r"^[\s\d.,:;%°+\-–—/×x()·|•→←↑↓★☆✔✖✅⚠️🔒⏸⏱⚖🚉🧭🔁⟲]*$")
TECH = {'WebGPU', 'WebGL2', 'GPU', 'CPU', 'FPS', 'HUD', 'JSON', 'CSV', 'ETCS', 'PZB', 'LZB', 'TBL1+', 'KVB', 'ATB', 'GSM-R', 'OK', 'ID', 'URL', 'MB', 'GB', 'km', 'km/h', 'RailPhone', 'Live World', 'SIFA', 'AFB', 'DMI', 'OSM', 'ODbL', 'DEM', 'AWS', 'Free Drive', 'Realistic', 'Balanced', 'Stable', 'Cinematic'}

def tokenize(src):
    """Geeft lijst segmenten: (kind, start, end, extra). kind: code, sq, dq, tpl_text, comment, regex.
    Template-expressies ${...} worden als code verwerkt (recursief via stack)."""
    out = []; i = 0; n = len(src); stack = []  # stack van 'tpl' (we zitten in template-literal tekst) of brace-diepte in ${}
    code_start = 0; depth = [0]
    def prev_sig(j):
        k = j - 1
        while k >= 0 and src[k] in ' \t\r\n': k -= 1
        return src[k] if k >= 0 else ''
    def prev_word(j):
        k = j - 1
        while k >= 0 and src[k] in ' \t\r\n': k -= 1
        e = k + 1
        while k >= 0 and (src[k].isalnum() or src[k] in '_$'): k -= 1
        return src[k + 1:e]
    mode = 'code'
    while i < n:
        c = src[i]
        if mode == 'code':
            if c == '/' and i + 1 < n and src[i + 1] == '/':
                j = src.find('\n', i); j = n if j < 0 else j; out.append(('comment', i, j)); i = j; continue
            if c == '/' and i + 1 < n and src[i + 1] == '*':
                j = src.find('*/', i + 2); j = n if j < 0 else j + 2; out.append(('comment', i, j)); i = j; continue
            if c == '/':
                p = prev_sig(i); w = prev_word(i)
                if p == '' or p in '(,=:[!&|?{};+-*%<>~^' or w in ('return', 'typeof', 'case', 'of', 'in', 'void', 'yield', 'await'):
                    j = i + 1; cls = False
                    while j < n:
                        if src[j] == '\\': j += 2; continue
                        if src[j] == '[': cls = True
                        elif src[j] == ']': cls = False
                        elif src[j] == '/' and not cls: break
                        elif src[j] == '\n': break
                        j += 1
                    j += 1
                    while j < n and src[j].isalpha(): j += 1
                    out.append(('regex', i, j)); i = j; continue
            if c in '\'"':
                j = i + 1
                while j < n and src[j] != c:
                    if src[j] == '\\': j += 1
                    j += 1
                out.append(('sq' if c == "'" else 'dq', i, j + 1)); i = j + 1; continue
            if c == '`':
                stack.append(depth[0]); mode = 'tpl'; tstart = i + 1; i += 1; continue
            if c == '{': depth[0] += 1
            elif c == '}':
                if stack and depth[0] == stack[-1]:
                    # einde van ${...} → terug naar template-tekst
                    mode = 'tpl'; tstart = i + 1; i += 1; continue
                depth[0] -= 1
            i += 1; continue
        if mode == 'tpl':
            if c == '\\': i += 2; continue
            if c == '`':
                out.append(('tpl_text', tstart, i)); stack.pop(); mode = 'code'; i += 1; continue
            if c == '$' and i + 1 < n and src[i + 1] == '{':
                out.append(('tpl_text', tstart, i)); depth[0] += 0; mode = 'code'; i += 2; continue
            i += 1; continue
    return out

NLW = set('het een van niet naar voor wordt worden geen nog bij uit ook zijn deze dit wat alle alleen kies rit trein treinen reiziger reizigers opslaan instellingen starten laden beschikbaar tijdens wanneer binnen buiten kaart vertrek aankomst perron halte overstap dienstregeling vertraging snelheid rijden remmen deur deuren sein seinen machinist conducteur uur minuten opnieuw terug sluiten fout klaar bezig wachten kopen betalen saldo verbinding spelers sessie zoeken verwijderen toevoegen tonen huidige volgende vorige werkt gebruik hier waar welke jouw je jij uw zie meer minder stad station stations wissel spoor lijn dag nacht regen sneeuw weer geluid scherm knop klik druk toets tijd prijs kaartje zitplaats rijtuig klasse bestemming richting ongeveer en met op te om dan als maar is'.split())
def looks_dutch(s): return any(w.lower() in NLW for w in re.findall(r"[A-Za-zÀ-ÿ]+", s))
def esc(s): return s.replace('\\', '\\\\').replace("'", "\\'")

def ui_text(s):
    x = s.strip()
    if not x or SKIP_TXT.match(x) or not WORD.search(x): return False
    if x in TECH: return False
    if re.search(r"[{};=<>]|^\w+\(|=>|^https?:|^[\w.\-/]+\.(js|json|png|glb|css)$", x): return False
    return True

def wrap_file(path, dry=False):
    src = open(path, encoding='utf-8').read(); segs = tokenize(src); edits = []; new = []
    lines_ok = set(m.start() for m in re.finditer(r'i18n-ok', src))
    def line_has_ok(pos):
        a = src.rfind('\n', 0, pos) + 1; b = src.find('\n', pos); b = len(src) if b < 0 else b
        return 'i18n-ok' in src[a:b]
    # 1) template-tekst: >tekst< (ook over ${} heen binnen dezelfde tekstknoop is lastig: alleen pure tekstknopen + eenvoudige ${x})
    for k, (kind, a, b) in enumerate(segs):
        if kind != 'tpl_text' or line_has_ok(a): continue
        t = src[a:b]
        for m in re.finditer(r'(>|^)([^<>]+?)(?=<|$)', t):
            txt = m.group(2); lead = len(txt) - len(txt.lstrip()); trail = len(txt) - len(txt.rstrip()); core = txt.strip()
            if not ui_text(core): continue
            if m.group(1) == '' and m.start() == 0 and not t.startswith('>') and a > 0 and src[a - 1] == '`' and '<' not in t: pass
            if m.group(1) == '' and not (m.start(2) == 0 and (src[a - 1] == '}' )) and m.start(2) != 0: continue
            # tekst aan het begin van een segment na ${…}: alleen als het segment een tekstknoop voortzet; anders overslaan
            if m.group(1) == '' and src[a - 1] == '}': continue
            if m.group(1) == '' and src[a - 1] == '`' and not re.search(r'[a-zà-ÿ]{3,} [a-zà-ÿ]{2,}', core): continue
            s0 = a + m.start(2) + lead; s1 = a + m.end(2) - trail
            edits.append((s0, s1, "${_t('" + esc(core) + "')}")); new.append(core)
    # 2) gewone strings
    for k, (kind, a, b) in enumerate(segs):
        if kind not in ('sq', 'dq') or line_has_ok(a): continue
        q = src[a]; body = src[a + 1:b - 1]
        if '\\n' in body: continue
        pre = src[max(0, a - 40):a]
        if re.search(r"(\b_t|\bt|\btx|\bimport|\bfrom|require|querySelector(All)?|getElementById|\$|\$\$|addEventListener|setAttribute|classList\.\w+|console\.\w+)\(\s*$", pre): continue
        if re.search(r"(===|!==|==|!=|case)\s*$", pre) or re.search(r"^\s*(===|!==|==|!=|\))", src[b:b + 5]): continue
        if re.match(r"\s*:", src[b:b + 3]) and re.search(r"[{,]\s*$", pre): continue  # objectsleutel
        if '<' in body and '>' in body:
            parts = []; last = 0; changed = False
            for m in re.finditer(r'>([^<>]+)<', body):
                txt = m.group(1); core = txt.strip()
                if not ui_text(core): continue
                lead = len(txt) - len(txt.lstrip()); trail = len(txt) - len(txt.rstrip())
                s0 = m.start(1) + lead; s1 = m.end(1) - trail
                parts.append(body[last:s0]); parts.append(q + " + _t('" + esc(core.replace("\\'", "'")) + "') + " + q); last = s1; changed = True; new.append(core.replace("\\'", "'"))
            if changed:
                parts.append(body[last:]); edits.append((a, b, q + ''.join(parts) + q))
            continue
        # gewone tekst: alleen in duidelijke UI-contexten
        ctx = re.search(r"(toast|say|notify|alert|confirm|modal|setText|msg|message|label|title|placeholder|hint|text|status|err|error|reason|note|desc|name)\s*[:=(,]\s*$|\[\s*[^\[\]]{0,40},\s*$|\(\s*$|\?\s*$|:\s*$|\|\|\s*$|\+\s*$", pre)
        if not ctx: continue
        core = body
        pairlabel = re.search(r"\[\s*(['\"])[^'\"]{0,30}\1\s*,\s*$|\[\s*-?[\d.]+\s*,\s*$", pre) and re.match(r"[A-ZÀ-Ý][a-zà-ÿ]{1,}", core) and WORD.search(core) and core not in TECH
        if pairlabel and not re.search(r"/|--|#", core):
            val = core.replace("\\'", "'"); edits.append((a, b, "_t('" + esc(val) + "')")); new.append(val); continue
        if not ui_text(core) or len(core) < 4: continue
        if not re.search(r"[a-zà-ÿ]{3,}", core): continue
        if re.fullmatch(r"\s*[A-Za-z0-9_.\-:#]+\s*", core): continue  # één token: sleutel, id, class, eenheid → niet omzetten
        if re.search(r"/|px\b|--|#[0-9a-fA-F]{3}|^\s*[.:#\-]|\b(rgba?|hsl|var)\(", core): continue  # MIME, CSS, paden
        words = re.findall(r"[A-Za-zÀ-ÿ]{2,}", core)
        if not (looks_dutch(core) or (len(words) >= 2 and re.match(r"\s*[^a-z]", core) and ' ' in core.strip())): continue
        val = core.replace("\\'", "'").replace('\\"', '"')
        edits.append((a, b, "_t('" + esc(val) + "')")); new.append(val)
    edits.sort(key=lambda e: e[0])
    # overlappende bewerkingen weglaten
    res = []; last_end = -1
    for e in edits:
        if e[0] >= last_end: res.append(e); last_end = e[1]
    out = src
    for s0, s1, rep in reversed(res): out = out[:s0] + rep + out[s1:]
    if '_t(' in out and not re.search(r"import \{[^}]*\b_t\b[^}]*\} from '[^']*i18n\.js'", out):
        m = re.search(r"import \{([^}]*)\} from '([^']*core/i18n\.js)';", out)
        if m: out = out[:m.start(1)] + m.group(1).rstrip() + ', _t ' + out[m.end(1):]
        else:
            import os
            rel = os.path.relpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'core', 'i18n.js'), os.path.dirname(os.path.abspath(path)))
            rel = rel if rel.startswith('.') else './' + rel
            first = re.search(r"^import .*$", out, re.M)
            line = f"import {{ _t }} from '{rel}';\n"
            out = (out[:first.start()] + line + out[first.start():]) if first else line + out
    if not dry: open(path, 'w', encoding='utf-8').write(out)
    return sorted(set(new)), len(res)

if __name__ == '__main__':
    p = sys.argv[1]; new, n = wrap_file(p, '--dry' in sys.argv)
    print(json.dumps({'file': p, 'edits': n, 'texts': new}, ensure_ascii=False, indent=1))

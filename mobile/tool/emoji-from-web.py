# Website ki emoji fehrist (web/src/lib/emoji.ts) ko Dart mein likhta hai: python tool/emoji-from-web.py ../web/src/lib/emoji.ts
import re, sys
t = open(sys.argv[1], encoding='utf-8').read()
groups = re.findall(r"\['([^']+)', '([^']+)', `(.*?)`\]", t, re.S)
assert len(groups) > 6, len(groups)
out = "// Har emoji aur us ke naam, talash ke liye. Haath se na likhein: tool/emoji-from-web.py se bani hai.\n// Asal: emojibase-data 18.0.0 (MIT), licence assets mein.\nconst emojiData = <(String, String, String)>[\n"
for name, sign, words in groups:
    assert "'''" not in words and '\\' not in words and '$' not in words, name
    out += f"  ('{name}', '{sign}', '''{words}'''),\n"
open('lib/look/emoji.g.dart', 'w', encoding='utf-8', newline='').write(out + "];\n")
print([(g[0], g[2].count('\n') + 1) for g in groups])

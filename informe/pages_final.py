# Calcula el número de página de cada título del índice a partir del PDF. Uso: python3 pages_final.py EFT|EP3 archivo.pdf
import subprocess, json, re, sys, os
modo, pdf = sys.argv[1].upper(), sys.argv[2]
txt = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True).stdout
pages = txt.split("\f")
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_final.js"), encoding="utf8").read()
bloque = src[src.index("const IDX = ["):src.index("];", src.index("const IDX = ["))]
idx = re.findall(r'\["([\d.]+)", "([^"]+)"\]', bloque)
out = {}
for k, t in idx:
    for i, p in enumerate(pages):
        if i < 2: continue  # portada e índice
        if any(l.strip() == t for l in p.splitlines()):
            out[k] = str(i + 1); break
json.dump(out, open(f"pages_{modo}.json", "w"))
print(len(out), "de", len(idx), "títulos;", len(pages) - 1, "páginas")

# Rewrites the data <script> tags in index.html from the files in data/, with a fresh cache-busting version.
import os, re, sys, time
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); v = sys.argv[1] if len(sys.argv) > 1 else time.strftime("%Y%m%d%H%M")
p = os.path.join(root, "index.html"); h = open(p).read()
tags = "".join('<script src="data/%s?v=%s"></script>\n' % (f, v) for f in sorted(os.listdir(os.path.join(root, "data"))) if f.endswith(".js"))
h = re.sub(r"<!--data-->\n.*?<!--/data-->", "<!--data-->\n" + tags + "<!--/data-->", h, flags=re.S)
h = re.sub(r"\?v=[0-9]+", "?v=" + v, h); open(p, "w").write(h); print(tags.count("<script"), "data files")

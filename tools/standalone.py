"""Bundle the public site as a single, portable HTML file."""
from base64 import b64encode
from html import escape
from pathlib import Path
import argparse
import subprocess

ROOT = Path(__file__).resolve().parent.parent

def render(esbuild):
    def read(name):
        return (ROOT / name).read_text(encoding="utf-8")

    script = subprocess.run(
        [esbuild, "src/app.js", "--bundle", "--minify", "--format=iife", "--target=es2020"],
        cwd=ROOT, check=True, capture_output=True, text=True,
    ).stdout
    credits = read("vendor/fflate-LICENSE.txt") + "\n\n" + read("src/model/FONT-LICENCE.txt")
    icon = "data:image/svg+xml;base64," + b64encode((ROOT/"logo.svg").read_bytes()).decode("ascii")
    html = read("index.html").replace("./logo.svg", icon)
    html = html.replace('<link rel="stylesheet" href="./style.css">', '<style>'+read("style.css")+'</style>')
    html = html.replace('<script type="module" src="./src/app.js"></script>',
                        '<details hidden><summary>Third-party notices</summary><pre>' + escape(credits)
                        + '</pre></details>\n<script>' + script + '</script>')
    return html

if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('destination', type=Path)
    cli.add_argument('--esbuild', default='esbuild')
    args = cli.parse_args()
    html = render(args.esbuild)
    args.destination.parent.mkdir(exist_ok=True, parents=True)
    args.destination.write_text(html, encoding='utf-8')

"""Refresh the experiment's desktop from the main site, without its photo scene."""
from pathlib import Path
import re

root = Path(__file__).resolve().parents[2]
source = (root / 'index.html').read_text()
source = source.replace('<head>', '<head>\n  <base href="/" target="_top">\n  <meta name="robots" content="noindex, nofollow">', 1)
source = source.replace('<body>', '<body class="lamp-is-on desktop-has-been-tried" data-no-private-lock>', 1)
source = source.replace('url("assets/banker-lamp-imac-scene-v7-radio-cordless-aligned.png")', 'none')
source = re.sub(r'<img class="monitor-(?:shadow-pass|photo|light-pass)"[^>]+>', '', source)
source = source.replace('</head>', '<link rel="stylesheet" href="/experiment/desktop.css?v=1">\n</head>', 1)
source = source.replace('</body>', '<script src="/experiment/desktop-bridge.js?v=1"></script>\n</body>', 1)
(root / 'experiment/desktop.html').write_text(source)
print('Desktop synchronized; the original page is unchanged.')

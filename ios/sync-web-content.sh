#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
rm -rf ios/WebContent
mkdir -p ios/WebContent/days
cp index.html archive.html nutrition.html app.js styles.css menu.css menu.js activity-dashboard.css activity-dashboard.js favicon.svg video_manifest.json ios/WebContent/
cp days/*.html ios/WebContent/days/
cp -R diagrams vendor assets ios/WebContent/
cp ios/activity-remote-native.js ios/WebContent/activity-remote.js
cp ios/tracker-native.js ios/WebContent/tracker-native.js
python3 - <<'PY'
from pathlib import Path
page = Path('ios/WebContent/index.html')
page.write_text(page.read_text().replace('</head>', '<script src="tracker-native.js" defer></script></head>'))
PY

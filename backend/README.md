# Bunny Database API for Activity

This Edge Script stores one versioned archive document in Bunny Database. It is intended for a single owner, protected by `ACTIVITY_PASSWORD`; Bunny database credentials stay in Edge Script secrets. The browser sends the password over HTTPS and keeps it only for the current tab.

1. Create a Bunny Database and an Edge Script in your Bunny account. Connect the database to the script so Bunny sets `BUNNY_DATABASE_URL` and `BUNNY_DATABASE_AUTH_TOKEN` as secrets.
2. Set a strong, unique `ACTIVITY_PASSWORD` as an Edge Script secret. Do not put it in GitHub, the HTML, or the browser URL.
3. Deploy `activity-api.js` as a standalone Edge Script, using Bunny's CLI or dashboard. Point the script at an HTTPS domain.
4. In Activity, choose **Connect Bunny**, enter the Edge Script base URL and password. Import your local JSON to populate the remote database if it is empty.

The API allows requests from `https://zanehuggins.github.io` and provides `GET /activity` and versioned `PUT /activity`. It does not expose the database token. The GitHub Pages site contains no workout records.

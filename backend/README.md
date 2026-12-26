# Bunny Database API for Activity

This Edge Script stores one versioned archive document in Bunny Database. It is intended for a single owner, protected by `ACTIVITY_PASSWORD`; Bunny database credentials stay in Edge Script secrets. The browser sends the password over HTTPS and keeps it only for the current tab.

1. The `runner-activity` Bunny Database in Ashburn is connected to the `lean-runner-activity-api` Edge Script. Bunny sets `BUNNY_DATABASE_URL` and `BUNNY_DATABASE_AUTH_TOKEN` as script secrets.
2. Set a strong, unique `ACTIVITY_PASSWORD` as an Edge Script secret. Do not put it in GitHub, the HTML, or the browser URL.
3. Publish `activity-api.js` as a standalone Edge Script. The public endpoint is `https://lean-runner-activity-api-5o6ur.bunny.run`.
4. In Activity, choose **Connect Bunny** and enter the password. Import your local JSON to populate the remote database if it is empty.

The API allows requests from `https://zanehuggins.github.io` and provides `GET /activity` and versioned `PUT /activity`. It does not expose the database token. The GitHub Pages site contains no workout records.

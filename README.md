# Lantern Isle

An original harbour trading and auction game for 3 to 5 merchants. Play the computer or friends online.

- `index.html`, `js/engine.js` (rules and computer merchants), `js/app.js` (screens): the game, with no build step.
- `js/online.js` and `api/room.js`: online rooms, stored in Upstash Redis.

The room service reads `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which Vercel adds when an Upstash for Redis
database is connected under the project's **Storage** tab. Redeploy once after connecting it.
Rooms use keys that start with `li:`, so the database can be shared with other games.

Check it at `/api/room?ping=1`: it should return `{"ok":true,"db":true}`.

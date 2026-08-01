# NVC Coach — Backend

This is a small API that holds your Claude API key and proxies requests from the app
to Claude. It exists so the key never ships inside the mobile app (where it could be
extracted). The primary version here (`src/server.js`) is a plain Node/Express server
meant to be deployed on **Railway**, since that's what you're already set up with. A
Cloudflare Workers version (`src/index.js`) is also still in this folder if you ever
want that instead — see the bottom of this file.

## 1. Get an Anthropic API key

1. Go to https://console.anthropic.com and sign in (or create an account).
2. Add billing (this is separate from any Claude subscription — it's pay-as-you-go
   API usage, typically fractions of a cent per request for this app).
3. Create an API key under **API Keys**. Copy it — you won't see it again.

## 2. Deploy to Railway

Install the CLI and log in:

```bash
npm install -g @railway/cli
railway login
```

From inside this folder, create (or link) a project and set your secret:

```bash
cd nvc-coach-backend
railway init
railway variable set ANTHROPIC_API_KEY=sk-ant-your-key-here
```

`railway init` creates a new Railway project and links this folder to it. If you'd
rather attach it to a project you already created in the Railway dashboard, use
`railway link` instead.

Deploy:

```bash
railway up
```

Railway detects the Node app automatically (via `package.json`) and runs
`npm install` then `npm start`, which launches `src/server.js`.

## 3. Get a public URL

By default a Railway service isn't exposed to the internet yet. Generate a public
domain for it:

```bash
railway domain
```

This prints a URL like `https://nvc-coach-backend-production.up.railway.app`. Copy
it — you'll paste it into `nvc-coach-app/config.js` as `API_URL`.

## 4. Test it

```bash
curl -X POST https://your-service.up.railway.app \
  -H "Content-Type: application/json" \
  -d '{"message": "My roommate keeps leaving dishes in the sink and it drives me crazy", "history": []}'
```

You should get back `{"reply": "..."}` — a short, plain-text response (2–3 sentences,
naming a concrete feeling and ending with an open question). The optional `history`
field takes the last few exchanges as `[{"role": "user" | "coach", "text": "..."}]` so
follow-up replies build on the conversation instead of starting fresh each time — the
app already manages this for you automatically.

## Notes

- The model defaults to `claude-sonnet-5`. To change it, set an `ANTHROPIC_MODEL`
  variable in Railway (`railway variable set ANTHROPIC_MODEL=...`) for a
  cheaper/faster model if you want to lower cost per request.
- Your API key only lives in Railway's environment variables — it's never committed
  to the code.
- Railway's free trial/usage tier is enough to start; a low-traffic app like this
  costs very little to run.

## Alternative: Cloudflare Workers

If you ever want to switch off Railway, `src/index.js` is a ready-to-go Cloudflare
Workers version of the same API (same prompt, same `{ reply }` response shape). Use
`npm run cf:dev`, `npm run cf:secret:set`, and `npm run cf:deploy` (all defined in
`package.json`) with `wrangler.toml` already configured — you don't need both running
at once, this is just kept here as a fallback.

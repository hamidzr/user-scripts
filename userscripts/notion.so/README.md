# Notion: open in desktop app

Opens Notion page links in the Notion desktop app instead of the browser, skipping login and marketing pages, with a per-page opt-out to stay on the web.

## What it does

- runs at document start on `app.notion.com`, `www.notion.so`, and `notion.so`
- redirects to `notion://<host><path><query><hash>` for workspace page URLs
- on `app.notion.com`, where pages live under `/p/`, everything else (sign-in, settings, invites) stays in the browser
- on the older hosts, skips the root URL, marketing and auth pages (for example `/login`, `/pricing`, `/signup`, `/templates`, `/mcp`)
- skips URLs with OAuth parameters (`client_id`, `redirect_uri`, `response_type`, `code_challenge`)
- opt out per page with `?web=1` or `#web`
- redirects each URL once per tab session, so going back to a page does not loop

### Limitations

- the redirect only works if the Notion desktop app is installed and registers the `notion://` scheme
- the skip list for the older hosts is a fixed set of first path segments and must be updated when Notion adds new marketing paths

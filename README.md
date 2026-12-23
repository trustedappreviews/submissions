# Trusted App Reviews — Public Submissions Feed

Submit your iOS or Android app to **Trusted App Reviews** by opening a Pull Request that adds one small JSON file under `apps/`.

> **Prefer the web form?** You can also paste an App Store or Google Play link directly on the website's `/submit` page for an instant live preview without using Git.

## How it works

1. Fork this repository and create a new file at `apps/<your-app-slug>.json` (lowercase letters, numbers, and hyphens only).
2. Add your public App Store and/or Google Play URL, choose one directory category, and write a concise one-line `useCase` (10–160 characters).
3. Open a Pull Request. Automated checks verify JSON syntax, store URL format, category slug, and duplicate store IDs.
4. Once a maintainer merges your PR into `main`, our backend automatically fetches your app's live icon, screenshots, pricing, version, and publisher details directly from the App Store and Google Play, and creates or queues your listing.

## Example file (`apps/pocket-index.json`)

```json
{
  "appleUrl": "https://apps.apple.com/us/app/pocket-index/id123456789",
  "playUrl": "https://play.google.com/store/apps/details?id=com.example.pocketindex",
  "category": "productivity",
  "useCase": "Offline-first reference index with instant full-text search."
}
```

### Allowed fields

| Field | Required | Rules |
| --- | --- | --- |
| `appleUrl` | At least one of `appleUrl` or `playUrl` | Canonical `https://apps.apple.com/.../id<digits>` URL |
| `playUrl` | At least one of `appleUrl` or `playUrl` | Canonical `https://play.google.com/store/apps/details?id=<package>` URL |
| `category` | Yes | One of: `productivity`, `utilities`, `education`, `health-fitness`, `finance`, `photo-video`, `travel`, `lifestyle`, `games` |
| `useCase` | Yes | Plain text, 10–160 characters, no HTML tags |
| `displayName` | No | Optional plain text, up to 80 characters (live store title is used by default) |
| `detail` | No | Optional plain text summary, up to 1200 characters |

### What does **not** go in a Pull Request

Keep PR files strictly minimal. Do **not** include icons, screenshots, prices, websites, owner emails, or badge flags:

- **Icons, screenshots, pricing, and versions** are scraped live from the App Store and Google Play so listings never go stale.
- **Websites, verified publisher ownership, and dofollow `"Featured on Trusted App Reviews"` badges** are managed directly on the Trusted App Reviews website after your app is published (and require publisher verification).
- **Existing, claimed, or moderated apps** are never overwritten by Pull Requests.

## Local validation

You can validate your JSON file locally before opening a PR (Node.js 20+ required, zero external dependencies):

```bash
node scripts/validate.mjs
```

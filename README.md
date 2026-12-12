# Authentic Diesel backend

One endpoint, `POST /api/contact`. It takes the quote form from all four landing pages and the request form from the main website, and emails each lead to `FIRST_EMAIL` and `SECOND_EMAIL` through [Resend](https://resend.com).

```bash
bun install
cp .env.example .env   # then fill it in; every variable is explained there
bun run dev            # http://localhost:3001; with a real .env this sends real emails
bun run test           # never contacts Resend
bun run lint
bun run build
bun run start          # serves the build, also on port 3001
```

## Recipients

Each address gets its own email, so one failing doesn't block the other. The request succeeds if Resend accepts at least one. An address that is missing or invalid is skipped with a `contact.recipient_skipped` warning in the log. If neither can be used, Resend isn't called and the visitor gets a 500.

## Payload

Send JSON with `Content-Type: application/json`. The landing pages (`ag1` to `ag4`) and the main website have different fields.

### Landing pages

| Field | Pages | Required | Rules |
|---|---|---|---|
| `first_name` | all | yes | up to 80 characters |
| `last_name` | all | yes | up to 80 characters |
| `phone` | all | yes | 10 to 15 digits; punctuation and an extension are fine |
| `email` | all | no | a valid address; becomes the email's reply-to |
| `vehicle` | all | no | up to 120 characters |
| `engine` | ag2, ag3 | yes | one of the form's options |
| `truck_type` | ag4 | yes | one of the form's options |
| `service` | all | yes | one of that page's options |
| `message` | all | no | up to 3000 characters |
| `gclid`, `gbraid`, `wbraid` | all | no | Google Ads click IDs: letters, digits, `_`, `-` and `.`, up to 512 characters. Anything else is dropped with a `contact.click_id_dropped` warning in the log; it never blocks the lead |
| `source` | all | on localhost | `ag1`, `ag2`, `ag3` or `ag4` (`main` for the main website's form) |
| `website` | all | leave empty | honeypot: if it's filled in, nothing is sent |

### Main website

Used for requests from `https://authenticdieselservice.com` and `https://www.authenticdieselservice.com`.

| Field | Required | Rules |
|---|---|---|
| `name` | yes | up to 120 characters |
| `phone` | yes | 10 to 15 digits; punctuation and an extension are fine |
| `email` | yes | a valid address; becomes the email's reply-to |
| `vehicle` | yes | up to 160 characters |
| `ymm` | no | year / make / model, up to 160 characters |
| `service` | yes | one of the form's options |
| `description` | no | up to 3000 characters |
| `date` | no | preferred date, `YYYY-MM-DD` |
| `contact` | yes | `Phone`, `Text` or `Email` |
| `source` | on localhost | `main` |
| `website` | leave empty | honeypot |

### Both

Optional fields can be missing, `null` or `""`. Extra fields are ignored.

On a site's own domain, the `Origin` header decides which form a lead came from and `source` is ignored. `source` is only used for other allowed origins, such as localhost.

The option lists live in `lib/contact/forms.ts` and must match the sites' option text exactly. When an option changes on a page, change it there too: `tests/forms-in-sync.test.ts` compares the two.

## Responses

Success is `{ "ok": true, "id": "..." }`. Errors look like this; `fields` is only there for a 422:

```json
{
  "ok": false,
  "error": {
    "code": "validation_failed",
    "message": "Some fields need attention.",
    "fields": { "phone": "Enter a valid phone number with area code." }
  }
}
```

| Status | Code | Meaning |
|---|---|---|
| 200 | | Resend accepted at least one email (or the honeypot was filled in) |
| 400 | `invalid_json` | The body isn't a JSON object |
| 403 | `origin_not_allowed` | The origin isn't in `ALLOWED_ORIGINS` |
| 413 | `payload_too_large` | The body is over 32 KB |
| 415 | `unsupported_media_type` | The body wasn't sent as JSON |
| 422 | `validation_failed` | See `fields` |
| 429 | `rate_limited` | See the `Retry-After` header |
| 500 | `server_error` | A required variable or both recipients are missing, or something unexpected broke; see the log |
| 502 | `email_failed` | Resend accepted neither email, or couldn't be reached |

Leads aren't stored anywhere. After a 500 or 502 the lead is lost unless the visitor tries again or calls, so the page should show `error.message`, which includes the phone number.

## Calling it from a landing page

```js
const data = Object.fromEntries(new FormData(event.currentTarget))
const response = await fetch(`${API_URL}/api/contact`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...data, source: 'ag1' }),
})
const result = await response.json()
// Go to /thank-you/ only when result.ok is true.
```

Honeypot markup, placed inside the form:

```jsx
<div aria-hidden="true" style={{position: "absolute", left: "-9999px"}}>
  <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
</div>
```

The landing pages already do all of this in `app/QuoteForm.js`, with the URL and `source` in `app/config.js`.

## Limits to know about

- `bun run start` always uses port 3001. If a host assigns the port through `PORT`, start it with `bunx next start` there.
- The rate limit is kept in memory. It resets on restart, and each server instance counts separately. On serverless hosting such as Vercel it's only a partial limit, so move it to a shared store (Redis, for example) if spam gets through.
- `TRUSTED_PROXY_COUNT` must match the hosting, or the limit applies to the wrong IP address.
- If Resend doesn't answer, the request can take about 17 seconds before it fails (two 8-second attempts).

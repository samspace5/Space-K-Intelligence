# Integrations

Nothing in this list has been called.

| Provider | Environment | Phase 1 behaviour |
| --- | --- | --- |
| Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL` | Used for profile extraction only when both are set. The model name is never hard-coded. |
| Google Places | `GOOGLE_PLACES_API_KEY` | Not called. Not suitable as the only source for non-local industries. |
| Search | `SEARCH_API_KEY` | Not called. |
| PageSpeed Insights | `PAGESPEED_API_KEY` | Not called. |
| Licensed B2B data | `B2B_DATA_API_KEY` | Not called. Required later for industries Places does not cover. |
| Email verification | `EMAIL_VERIFICATION_API_KEY` | Not called. |
| Resend | `RESEND_API_KEY` | Not called. Invites are not emailed. |
| Gmail | `GMAIL_CLIENT_ID` | Not connected. |
| Microsoft 365 | `MICROSOFT_CLIENT_ID` | Not connected. |

The integrations screen reads only whether each variable is non-empty. It reports `tested: false` in every case. Credentials stay in the server environment: `functions/.env` on your computer, and Vercel environment variables in production. Spark has no Secret Manager. Do not commit the filled-in file, and do not copy these values into `VITE_` variables. If `GEMINI_API_KEY` or `GEMINI_MODEL` is empty, extraction does not call Gemini.

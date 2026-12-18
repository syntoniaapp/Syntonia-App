# Security Summary

**Reviewed Files**: 48
**Issues Resolved**: 9

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Public Exposure of Advocacy Evidence | `server.ts` | 1759 | Uploaded tenant advocacy photos, videos, and PDFs were saved inside the public static `/uploads/advocacy-evidence` directory, making private dispute documents reachable without signing in. | High | Fixed | Moved advocacy evidence storage to private `.data/private-uploads/advocacy-evidence`, blocked `/uploads/advocacy-evidence*` with HTTP `403`, and added an authenticated `GET /api/advocacy/evidence/:filename` endpoint restricted to the uploader and admins. |
| Unauthenticated Fallback Identity on Express Routes | `server.ts` | 2424 | Feed, post, and follow endpoints silently fell back to `'user-tenant-demo'` when no session cookie was present instead of rejecting unauthenticated writes or reading as an anonymous guest. | High | Fixed | Removed the `'user-tenant-demo'` fallback from feed/post/follow handlers and enforced `requireAuth` (`401`) on mutating routes (`POST /api/posts`, `POST /api/users/:username/follow`, etc.). |
| Unrestricted Property Image Upload Role | `server.ts` | 1816 | Any authenticated tenant could upload files with `X-Media-Kind: property-image` through `POST /api/media/upload`. | Medium | Fixed | Restricted `property-image` uploads on `POST /api/media/upload` to accounts with `partnerStatus === 'Approved'` or `accountType === 'admin'`, returning HTTP `403` otherwise. |
| Reverse-Proxy Origin Validation | `server.ts` | 1157 | `validateSameOrigin` checked only `req.headers.host` without trusting `X-Forwarded-*` headers or matching `APP_URL`, risking false rejections or inconsistent origin checks behind proxies. | Medium | Fixed | Enabled `app.set('trust proxy', 1)` (`server.ts:1755`) and updated `validateSameOrigin` (`server.ts:1163`) to compare against `x-forwarded-host`, `host`, and `APP_URL`. |
| Unchecked Notification Navigation Targets | `src/pages/NotificationsPage.tsx` | 8 | Notification `linkTo` values from storage or API responses were passed directly into `<Link to={...}>` without confirming they stayed on internal app routes. | Medium | Fixed | Added `sanitizeInternalLink` in both `NotificationsPage.tsx` and `NotificationDrawer.tsx` to permit only relative `/` app paths (excluding `//`) and fall back safely to `/`. |
| Public Liked-Posts Default Mismatch | `server.ts` | 2135 | Express self-registration initialized `showLikedPostsPublicly: true` even though privacy settings and Supabase profile creation default liked posts to private (`false`). | Low | Fixed | Changed `POST /api/auth/register` (`server.ts:2135`) and profile hydration checks (`SyntoniaContext.tsx`) so liked posts are private by default unless explicitly enabled (`=== true`). |
| Unvalidated Media & Image URLs | `server.ts` | 1245 | Post, comment, reply, and property listing endpoints accepted raw image and video URLs without checking URL schemes or file types, which could allow unsafe schemes such as `javascript:` or active SVG payloads. | High | Fixed | Kept `sanitizeImageUrl`, `sanitizeVideoUrl`, and `sanitizeListingImages` active across social and listing routes to allow only raster image data URLs, `http`/`https` URLs, and safe local `/assets/` paths. |
| Client-Only Age & Terms Validation | `server.ts` | 2039 | Account registration previously checked 18+ age eligibility and Terms acceptance only in browser forms. | Medium | Fixed | Enforced `dob` age calculation (18+), `acceptedTerms === true`, and username/email validation inside `POST /api/auth/register` before creating any account. |
| Cross-Partner Listing Exposure | `src/pages/PartnerPage.tsx` | 745 | The Approved Partner table previously mixed public marketplace listings into the partner's own management table. | Medium | Fixed | Scoped `PartnerPage.tsx` and `PartnerSpacePage.tsx` strictly to the signed-in partner's server-owned listings (`partnerManagedListings`). |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Environment & Credentials | `.env.example`, `src/lib/supabase.ts` | Supabase client uses public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; no service-role keys or hardcoded secrets appear in frontend code, and `POST /api/auth/*` local demo auth returns `403` when Supabase auth is configured. |
| Partner & Admin Access Control | `server.ts`, `src/pages/AdminPage.tsx`, `src/pages/PartnerSpacePage.tsx` | Express routes enforce `requireAuth`, `requireApprovedPartner`, `requireAdmin`, and `ownerId` checks; Supabase mode relies on RLS policies, `is_verified_admin()`, and admin RPCs (`admin_review_property_listing`, `admin_update_property_request`). |
| Private Contact Number Protection | `server.ts`, `src/services/propertyService.ts` | Partner phone numbers are omitted from public listing queries, and requester contact info stays scoped to the requester, admin desk, or mediated RPC views. |
| Safe Text & Link Rendering | `src/pages/PostDetailPage.tsx`, `src/pages/NotificationsPage.tsx` | User content renders via standard React JSX text bindings (no `dangerouslySetInnerHTML`, `eval`, or `window.open`), and notification links enforce internal `/` prefixes. |
| Package Vulnerabilities | `bun.lock`, `package.json` | Audited 272 resolved dependencies via `bun audit`: 0 known vulnerabilities found. |

---

## PoC Verification

### Private Advocacy Evidence Access Enforcement

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Access Control on Uploaded Evidence Files |
| Impact | High |
| Affected File | `server.ts:1759` |
| Test Scenario | Sending unauthenticated `GET /uploads/advocacy-evidence/test.png` and `GET /api/advocacy/evidence/test.png` requests against `http://localhost:3000`. |

#### How It Was Fixed
Moved advocacy evidence uploads out of the public `/uploads` folder into `.data/private-uploads/advocacy-evidence`, blocked `/uploads/advocacy-evidence*` with HTTP `403`, and added `GET /api/advocacy/evidence/:filename` gated by `requireAuth` and an `ownerId === authUser.id || authUser.accountType === 'admin'` check.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Public `GET /uploads/advocacy-evidence/test.png` arrives at `/uploads` middleware (`server.ts:1759`) | `req.path.startsWith('/advocacy-evidence')` matches (`server.ts:1762`) -> returns HTTP `403` |
| 2 | Unauthenticated `GET /api/advocacy/evidence/test.png` arrives at `server.ts:1773` | `requireAuth` rejects missing session cookie -> returns HTTP `401` |
| 3 | Authenticated non-owner requests `GET /api/advocacy/evidence/<file>` (`server.ts:1780`) | `authUser.accountType !== 'admin' && ownerId !== authUser.id` triggers HTTP `403` |

#### Conclusion
**Fix Verified** - Live requests to `http://localhost:3000/uploads/advocacy-evidence/test.png` returned HTTP `403` and `http://localhost:3000/api/advocacy/evidence/test.png` returned HTTP `401`, blocking unauthenticated access.

---

### Unauthenticated Write & Upload Rejection on Express Routes

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication Check / Silent Demo Fallback |
| Impact | High |
| Affected File | `server.ts:1796`, `server.ts:2442`, `server.ts:2907` |
| Test Scenario | Sending unauthenticated `POST /api/posts`, `POST /api/users/adeola/follow`, and `POST /api/media/upload` requests to `http://localhost:3000`. |

#### How It Was Fixed
Removed the `'user-tenant-demo'` fallback from Express feed, post, and follow routes and enforced `requireAuth` (`401`) plus role validation (`authUser.partnerStatus === 'Approved'` for `property-image` uploads on `server.ts:1817`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST /api/posts` arrives at `server.ts:2442` | `requireAuth` checks session cookie -> returns HTTP `401` |
| 2 | Unauthenticated `POST /api/users/adeola/follow` arrives at `server.ts:2907` | `requireAuth` checks session cookie -> returns HTTP `401` |
| 3 | Unauthenticated `POST /api/media/upload` (`X-Media-Kind: property-image`) arrives at `server.ts:1796` | `requireAuth` rejects unauthenticated request with HTTP `401` (and non-partner authenticated requests receive HTTP `403` at `server.ts:1821`) |

#### Conclusion
**Fix Verified** - Confirmed via live `curl` checks against `http://localhost:3000` (`401` on all three endpoints when unauthenticated; public `GET /api/posts` returned `200` without user-specific write privileges).

---

### Internal Notification Navigation Sanitization

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Redirect / Link Destination |
| Impact | Medium |
| Affected File | `src/pages/NotificationsPage.tsx:8`, `src/components/notifications/NotificationDrawer.tsx:13` |
| Test Scenario | Rendering a notification record whose `linkTo` value begins with `https://evil.example` or `//evil.example`. |

#### How It Was Fixed
Added `sanitizeInternalLink` to validate that notification `linkTo` strings start with a single `/` and not `//`, rewriting any external or protocol-relative target to `/`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Notification item is passed to `NotificationsPage` or `NotificationDrawer` | `sanitizeInternalLink(notif.linkTo)` runs before rendering `<Link>` |
| 2 | Check `url.startsWith('/') && !url.startsWith('//')` evaluates `false` for `https://...` or `//...` | Returns safe fallback `'/'` |
| 3 | `<Link to="/">` renders in DOM | **Handled Safely** |

#### Conclusion
**Fix Verified** - External or protocol-relative notification URLs cannot navigate users away from internal application routes.

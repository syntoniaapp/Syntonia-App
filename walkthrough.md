# Security Summary

**Reviewed Files**: 36
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unvalidated Media & Image URLs | `server.ts` | 1183 | Post, comment, reply, and property listing endpoints accepted raw image and video URLs without checking URL schemes or file types, which could allow unsafe schemes such as `javascript:` or active SVG payloads. | High | Fixed | Added `sanitizeImageUrl`, `sanitizeVideoUrl`, and `sanitizeListingImages` to permit only raster image data URLs (`png`, `jpeg`, `jpg`, `webp`, `gif`), `http`/`https` URLs, and safe `/assets/` or `/src/assets/` paths without traversal sequences. |
| Client-Only Age & Terms Validation | `server.ts` | 1558 | Account registration checked the 18+ age requirement and Terms acceptance only in browser code; direct API requests could register an underage account or skip Terms acceptance. | Medium | Fixed | Enforced `dob` age calculation (18+), `acceptedTerms === true`, and username/email format validation inside `POST /api/auth/register` before creating any account. |
| Silent Login Fallback on Unknown Email | `server.ts` | 1529 | Submitting an unrecognized email address to `POST /api/auth/login` silently signed the caller into the default demo tenant account instead of rejecting the login. | Medium | Fixed | Changed `POST /api/auth/login` to return HTTP `400`/`401` on invalid or unregistered emails and updated `AuthPage.tsx` to display the error instead of navigating. |
| Cross-Partner Listing Exposure | `src/pages/PartnerPage.tsx` | 745 | The Approved Partner table combined the partner's own listings with the first 3 public marketplace listings, displaying another partner's property inside the wrong partner's management table. | Medium | Fixed | Updated `PartnerPage.tsx` to fetch and render only the signed-in partner's server-scoped `partnerManagedListings` and submit new properties through `createPartnerSpaceListing`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Partner & Admin Access Control | `server.ts` | `requireAuth`, `requireApprovedPartner`, `requireAdmin`, and listing `ownerId` checks enforce role and ownership boundaries on partner listings, property requests, and admin approvals. |
| Private Contact Number Protection | `server.ts` | Partner telephone numbers are omitted from public property listing payloads, and property request contact numbers are masked unless viewed by the requester or an admin. |
| Text & Link Rendering | `src/pages/PostDetailPage.tsx` | User-generated post text, comments, and replies render through standard React JSX bindings rather than raw HTML injection, and external WhatsApp links use `encodeURIComponent`. |
| Preview Account Switcher (Demo Only) | `server.ts` | `/api/auth/switch-account` remains intentionally active for previewing Ordinary Tenant, Approved Partner, and Admin flows in the local demonstration environment; it must be removed or disabled before connecting live Supabase authentication and production passwords. |

---

## PoC Verification

### Unsafe Image URL Injection in Comments & Listings

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Image / Media URL |
| Impact | High |
| Affected File | `server.ts:1183` |
| Test Scenario | Submitting `javascript:alert(1)` or `data:image/svg+xml;base64,PHN2Zy8+` as `mediaImage` to `POST /api/posts/post-1/comment` or inside `images` on `POST /api/partner/listings`. |

#### How It Was Fixed
Added strict scheme and raster-type allowlist helpers (`sanitizeImageUrl` and `sanitizeListingImages`) on the backend and file-type validation (`readValidatedImageFile`) on the client.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request with `mediaImage: "javascript:alert(1)"` arrives at `POST /api/posts/:id/comment` (`server.ts:1882`) | Input enters handler |
| 2 | `sanitizeImageUrl` (`server.ts:1183`) checks local `/assets/` prefixes, raster `RASTER_DATA_IMAGE_RE`, and `URL` protocol (`http:` / `https:`) | Returns `undefined` for `javascript:` and `data:image/svg+xml` |
| 3 | Endpoint sees `hasRawImage && !safeImage` (`server.ts:1892`) and rejects with HTTP `400` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unsafe URL schemes and SVG data URLs are rejected before storage or rendering.

---

### Server-Side 18+ Registration & Terms Bypass

#### Summary
| Field | Value |
|---|---|
| Issue Type | Client-Only Business Rule Enforcement |
| Impact | Medium |
| Affected File | `server.ts:1558` |
| Test Scenario | Sending a direct `POST /api/auth/register` request with `dob: "2012-05-01"` (under 18) or `acceptedTerms: false`. |

#### How It Was Fixed
Moved `calculateServerAge(dob)` and `req.body?.acceptedTerms === true` validation into `POST /api/auth/register`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Direct JSON payload arrives at `POST /api/auth/register` (`server.ts:1540`) | Bypasses React form validation |
| 2 | `calculateServerAge(dob)` computes `age < 18` at `server.ts:1558` | Fails age eligibility check |
| 3 | Handler responds with HTTP `400` and aborts user creation | **Handled Safely** |

#### Conclusion
**Fix Verified** - Underage or non-consented registrations cannot bypass form validation through direct API calls.

---

### Silent Fallback Login on Unregistered Email

#### Summary
| Field | Value |
|---|---|
| Issue Type | Incorrect Authentication Error Handling |
| Impact | Medium |
| Affected File | `server.ts:1529` |
| Test Scenario | Posting `{"email": "unknown.person@example.ng"}` to `POST /api/auth/login`. |

#### How It Was Fixed
Removed the fallback to `user-tenant-demo` when no matching account exists, returning HTTP `401`, and updated `AuthPage.tsx` and `SyntoniaContext.tsx` to check `{ ok, error }` before navigating.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unrecognized email arrives at `POST /api/auth/login` (`server.ts:1523`) | Email lookup runs |
| 2 | `store.users.find(...)` returns `undefined` (`server.ts:1529`) | No user matched |
| 3 | Server returns HTTP `401`; `AuthPage.tsx:103` halts navigation and shows error banner | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unknown email logins are rejected without granting a session cookie.

---

### Cross-Partner Listing Exposure in Partner Management View

#### Summary
| Field | Value |
|---|---|
| Issue Type | Improper Ownership Scoping in UI |
| Impact | Medium |
| Affected File | `src/pages/PartnerPage.tsx:745` |
| Test Scenario | Opening `/partner` as an Approved Partner and viewing the Managed & Submitted Listings table. |

#### How It Was Fixed
Replaced `[...partnerSubmittedProperties, ...properties.slice(0, 3)]` with server-filtered `partnerManagedListings` from `GET /api/partner/listings` (`server.ts:2445`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Approved Partner opens `/partner` (`src/pages/PartnerPage.tsx:41`) | `refreshPartnerSpaceListings()` runs |
| 2 | `GET /api/partner/listings` (`server.ts:2445`) filters `store.listings` by `item.ownerId === user.id` | Returns only listings owned by signed-in partner |
| 3 | `PartnerPage.tsx` renders `partnerManagedListings` in the table | **Handled Safely** |

#### Conclusion
**Fix Verified** - Each partner only views and manages their own submitted listings.

# grabit

## Overview

**grabit** is a full-stack marketplace where people create timed auctions, place bids, and follow auction changes live. It also includes **StateSync**: a small offline-first workspace that saves selected interface drafts locally and synchronizes them to the signed-in user's workspace on the server.

The browser application uses React, TypeScript, Vite, Zustand, Axios, Socket.IO Client, Dexie, and IndexedDB. The API uses Node.js, Express, TypeScript, Prisma, and PostgreSQL. Cloudinary stores uploaded images.

> **Important distinction:** StateSync saves interface/workflow drafts. It does not accept bids, create auctions, process payments, or replace the auction APIs. The server remains authoritative for those actions.

---

## Features

### Accounts and sessions

- Signup and login with bcrypt password hashing.
- Short-lived access token and rotating refresh token in HTTP-only cookies.
- Session restoration when the application opens.
- Axios retries a request once after refreshing an expired access token.
- Protected frontend routes and authenticated backend endpoints.

### Auctions

- Public auction browsing, search, categories, status and price filters, sorting, and pagination.
- Auction detail pages with image galleries, seller details, bid history, and countdowns.
- Seller flows for creating, editing, scheduling, cancelling, and deleting auctions.
- Server-validated bids and live bid/status updates through Socket.IO.
- Scheduled transitions from upcoming to active and active to ended.

### Account pages

- Seller profiles, dashboard statistics, auction and bid summaries, and wallet history.
- Admin-only wallet credit and debit API endpoints.
- The project does **not** currently have a payment gateway. Dashboard sale/win values are estimates, not completed payments.

### StateSync and offline behavior

- Persists selected workspace state and queued operations in IndexedDB.
- Keeps local workspace snapshots and pending operations separated by user ID.
- Automatically attempts sync when the browser reconnects.
- Displays offline, pending, syncing, synced, and failed states with a retry action.
- Receives same-user workspace changes over Socket.IO.
- Caches auction lists, details, and bid responses that were previously fetched. This is not a full offline copy of the marketplace.

---

## Tech Stack

| Area | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Styling | Tailwind CSS v4 |
| Routing | React Router |
| Client state | Zustand |
| HTTP | Axios |
| Live updates | Socket.IO / Socket.IO Client |
| Local persistence | Dexie.js and IndexedDB |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL through Prisma |
| Image storage | Cloudinary and Multer |
| Validation | Zod for StateSync request contracts |
| Tests | Node test runner for frontend tests; backend integration test files |

---

## Project Structure

```text
auction/
├── backend/
│   ├── app.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── seed.ts
│   │   └── seed-images.json
│   └── src/
│       ├── config/        # Environment loading
│       ├── controllers/   # Request handling and application rules
│       ├── db/            # Prisma/PostgreSQL connection
│       ├── jobs/          # Auction status scheduler
│       ├── middlewares/   # Authentication and admin checks
│       ├── routes/        # REST route declarations
│       ├── socket/        # Socket.IO authentication, rooms, events
│       ├── utils/         # Errors, cookies, uploads, shared helpers
│       └── workspace/     # StateSync contracts, service, and tests
└── frontend/
    ├── src/
    │   ├── api/           # Feature-level HTTP calls
    │   ├── components/    # Shared layout and UI components
    │   ├── hooks/         # Browser connectivity and countdown hooks
    │   ├── lib/           # Axios, IndexedDB, and pure helpers
    │   ├── pages/         # Route-level screens
    │   ├── store/         # Zustand stores
    │   └── types/         # API and workspace types
    └── test/              # Focused frontend tests
```

### Main frontend pages

| Route | Page | Purpose |
|---|---|---|
| `/` | `HomePage` | Featured and live marketplace content |
| `/auctions` | `AuctionsPage` | Search, filter, sort, and browse auctions |
| `/auctions/:id` | `AuctionDetailPage` | Auction details, bids, and live events |
| `/seller/:username` | `SellerPage` | Public seller profile and listings |
| `/auctions/create` | `CreateAuctionPage` | Signed-in seller's multi-step creation form |
| `/dashboard` | `DashboardPage` | Signed-in user's buyer/seller activity |
| `/profile` | `ProfilePage` | Signed-in user's profile |
| `/wallet` | `WalletPage` | Signed-in user's wallet and transactions |
| `/login` | `LoginPage` | Sign in |
| `/signup` | `SignupPage` | Create an account |
| `*` | `NotFoundPage` | Unknown frontend route |

The dashboard, profile, wallet, and create-auction pages are protected by a frontend route guard. The backend still performs its own authentication checks; the frontend guard is not a security boundary.

---

## Architecture

```text
Browser
  React pages and components
      │
      ├── Zustand stores ── IndexedDB (Dexie)
      │                        └── local drafts and selected cached responses
      │
      ├── Axios REST requests ── Vite /api proxy ── Express controllers
      │                                                ├── Prisma ── PostgreSQL
      │                                                └── Cloudinary (images)
      │
      └── Socket.IO Client ── authenticated Socket.IO server
                                ├── auction rooms
                                └── user-specific workspace room

Express server
  └── auction scheduler ── updates due auction statuses in PostgreSQL
                         └── emits status changes over Socket.IO
```

The backend follows a route → middleware → controller → database/service flow. The frontend follows a page/component → API module or Zustand store → backend flow.

---

## Application and asynchronous flows

### 1. Signup, login, and session restoration

```text
Signup form / login form
    │
    ├── Axios request with browser credentials enabled
    ▼
Express auth route
    ├── Validate required input
    ├── Signup: hash password with bcrypt and create user + wallet
    ├── Login: compare submitted password with stored hash
    ├── Create access token (15 minutes)
    ├── Create refresh token (7 days) and store it on the user record
    └── Set both tokens as HTTP-only cookies
            │
            ▼
Frontend Zustand auth store stores the returned user profile
    ├── Activates that user's local StateSync namespace
    └── Opens authenticated Socket.IO connection

On page load:
    GET /api/auth/checkauth
    ├── Valid cookie → restore user in Zustand
    └── Invalid/missing cookie → show signed-out state

On an API 401:
    Axios response interceptor
    ├── POST /api/auth/refreshtoken
    ├── Queue concurrent failed requests during one refresh
    └── Retry the original request once
```

The frontend does not put access or refresh tokens in localStorage. Signing out asks the backend to invalidate the stored refresh token and clear cookies. The frontend also stops StateSync and clears active in-memory account state; the signed-out user's user-keyed local draft data remains available for that same user to resume later.

### 2. Browsing and creating auctions

Auction data is fetched from the API and held in the auction Zustand store. The listing endpoint supports query parameters for filtering, sorting, and pagination. The browser may read a previously cached matching response while offline; a cache miss does not create data or pretend the server was reached.

Auction creation uploads image files first, then submits the returned Cloudinary image references with the auction fields. The backend validates the data and associates the auction with the authenticated seller.

### 3. Bidding

```text
User submits a bid
    │
    ▼
POST /api/auctions/:id/bid
    ├── Authenticate user
    ├── Lock the auction row and validate its current status/time
    ├── Check the bidder is not the seller
    ├── Check the minimum bid and wallet balance
    ├── Create bid and update current auction price in a transaction
    └── Return the server-confirmed bid
            │
            ├── REST response updates the bidder's UI
            └── Socket.IO informs viewers of the new bid/price
```

The UI reports success only after the server confirms the bid. An offline bid is **not** queued as an accepted bid. A bid draft may be saved as workspace UI state, but placing the bid still requires the live bid endpoint.

The current bid implementation checks that the bidder's wallet has enough balance. It does not debit that wallet or record a completed purchase payment. Payment processing is not implemented.

### 4. Auction scheduling

The backend scheduler runs once per second:

- Upcoming auctions whose start time has arrived become active.
- Active auctions whose end time has passed become ended.
- When an auction ends, the highest bid determines the winner; an auction with no bids has no winner.
- Status changes are broadcast to auction viewers and listing subscribers.

The database, not the browser countdown, is authoritative for auction status and winner selection.

### 5. Image upload

```text
Browser selects image
    │
    ├── Multipart form upload (image or profilePicture field)
    ▼
Multer writes a temporary file (5 MB maximum)
    │
    ▼
Backend uploads file to Cloudinary
    ├── Temporary file is removed after upload attempt
    └── API returns image URL and Cloudinary public ID
            │
            ▼
Frontend includes image references in profile/auction data
```

If Cloudinary is not configured or the upload fails, the API reports an error. The frontend must not treat a failed upload as a saved image.

### 6. Wallet and dashboard

The wallet page reads the authenticated user's balance and paginated transaction history. Admin credit/debit endpoints update the balance and create a transaction record in one database transaction. They require both a valid signed-in session and `isAdmin: true`.

Dashboard auction totals and winning/sales values are derived from auction and bid records. The API explicitly labels winning/sales values as estimates because no payment gateway or completed payment records exist.

---

## StateSync: what is synchronized

StateSync is for restorable interface state, not the business records themselves.

### State that may be saved

- Auction creation form draft and current form step.
- Auction edit form drafts.
- Auction list filters and sort/page state.
- Navigation location and selected auction.
- Bid input drafts.
- Page scroll positions.

### State that is not saved or accepted by StateSync

- Access/refresh tokens, passwords, admin flags, and wallet balances.
- Actual auction creation, auction edits, or uploaded file bytes.
- Actual bids, purchases, or payments.
- Arbitrary client-selected user identity.

The auction form is only a local/server workspace draft until the seller submits the real auction creation endpoint. Uploaded image files are not stored in IndexedDB as part of the draft; the draft can hold references to images already uploaded to Cloudinary.

### Online and offline synchronization

```text
Authenticated user edits workspace state
    │
    ├── Operation receives operationId, deviceId, userId, and baseVersion
    ├── User-scoped operation + snapshot are saved together in IndexedDB
    ├── UI updates immediately from the local snapshot
    │
    ├── Online → POST /api/workspace/sync
    │              ├── Server validates, serializes writes, and assigns versions
    │              ├── Accepted/duplicate operations are removed from local queue
    │              └── Rejected/unconfirmed operations remain queued with an error
    │
    └── Offline → operation stays in IndexedDB
                   └── browser "online" event triggers a sync attempt
```

Important behavior:

- IndexedDB stores workspaces by `userId`; queued operations carry their originating `userId`.
- Authentication must finish before the frontend hydrates a user's workspace.
- Logout/account switching aborts an active sync and resets in-memory workspace state, but preserves the previous user's pending operations in that user's namespace.
- Only the active user's queue is sent with the active session.
- The sync client sends batches of up to 50 operations. The backend accepts a maximum request body of 128 KB.
- Operation IDs make replays idempotent: a repeated operation ID is reported as `duplicate`, not applied again.
- The server locks a user's workspace row, applies unique operations in request order, and increments the server-owned version for each accepted operation.
- The server merges object patches recursively. Arrays/scalars replace the existing field; `null` clears a field.
- `baseVersion` is recorded, but the current service does not reject stale versions or create a separate conflict record. Concurrent edits are serialized by the server; for the same field, the later accepted patch wins. This is server ordering and merge behavior, not a full conflict-resolution UI.
- The frontend retries invalid batches one operation at a time. It keeps failed operations and allows unrelated operation scopes to proceed; operations dependent on a failed earlier change remain blocked.
- The app shows offline, pending, syncing, synced, and failed status. Pending changes are never labeled synced.
- Legacy unscoped IndexedDB rows from before account isolation are preserved but not automatically assigned to a user because their owner cannot be established safely.

### Workspace operation types

| Type | Purpose |
|---|---|
| `UPDATE_AUCTION_FORM` | Save a creation-form draft |
| `UPDATE_AUCTION_EDIT_FORM` | Save a draft for editing an auction |
| `CLEAR_AUCTION_FORM` | Remove the creation-form draft |
| `CLEAR_AUCTION_EDIT_FORM` | Remove an edit draft |
| `UPDATE_BID_DRAFT` | Save an unsubmitted bid amount for the UI |
| `CLEAR_BID_DRAFT` | Remove a bid draft |
| `UPDATE_FILTERS` | Save auction-list filter state |
| `UPDATE_NAVIGATION` | Save route/tab/selected-auction state |
| `UPDATE_SCROLL_POSITION` | Save a page scroll position |
| `CLEAR_WORKSPACE` | Clear workspace state and record the operation |

### Offline limitations

- Previously loaded route code may work during in-app offline navigation. A route chunk never downloaded before going offline cannot be guaranteed to load.
- Previously fetched auction lists/details/bids may be available from IndexedDB cache. Unfetched listings, fresh bid data, server mutations, and Cloudinary images may still require the network.
- This project does not configure a service worker for a guaranteed cold-start offline application shell.

---

## REST API

All API routes are mounted under `/api`. The frontend sends requests to the relative `/api` path with cookies enabled.

Successful controller responses generally use:

```json
{
  "statusCode": 200,
  "data": {},
  "message": "Human-readable result",
  "success": true
}
```

Errors handled by the shared async wrapper generally use `{ "success": false, "message": "..." }`. An endpoint can also return validation, authentication, authorization, not-found, or server errors.

### Authentication — `/api/auth`

| Method and path | Auth | Request | Result |
|---|---|---|---|
| `POST /api/auth/signup` | Public | JSON: `username`, `fullname`, `email`, `password` | Creates the user and zero-balance wallet; sets session cookies. Password must be at least 6 characters. |
| `POST /api/auth/login` | Public | JSON: `email`, `password` | Verifies credentials and sets session cookies. |
| `POST /api/auth/logout` | Access cookie | No body required | Invalidates the stored refresh token and clears cookies. |
| `GET /api/auth/checkauth` | Access cookie | None | Returns the signed-in user profile. |
| `POST /api/auth/refreshtoken` | Refresh cookie | None | Validates the refresh token against the database, rotates tokens, and sets new cookies. |

The signup form uses `fullName` internally; the frontend adapter maps it to the API's actual `fullname` field.

### Auctions — `/api/auctions`

The available categories are `ELECTRONICS`, `GAMING`, `FASHION`, `COLLECTIBLES`, `SNEAKERS`, `FURNITURE`, `BOOKS_MANGA`, and `OTHER`. Statuses are `UPCOMING`, `ACTIVE`, `ENDED`, and `CANCELLED`.

| Method and path | Auth | Query/body | Result and important rules |
|---|---|---|---|
| `GET /api/auctions` | Public | Query: `status` (default `ACTIVE`), `category`, `search`, `sortBy`, `page` (default 1), `minPrice`, `maxPrice` | Returns auctions plus pagination. 12 per page. `sortBy`: `asc`, `desc`, `priceLowToHigh`, `priceHighToLow`, `latest`. |
| `GET /api/auctions/seller/:sellerId` | Optional | Query: `status`, `sortBy` (default `latest`), `page` (default 1) | Public seller listings, 12 per page. Sort options: `latest`, `oldest`, `endingSoonest`, `priceLowToHigh`, `priceHighToLow`. Cancelled listings are visible only to their seller. |
| `GET /api/auctions/my` | Access cookie | Query: `status`, `sortBy` (default `latest`), `page` (default 1) | Signed-in user's auctions, 8 per page. Sort options: `latest`, `oldest`, `highestBid`; `highestBid` selects ended auctions. |
| `GET /api/auctions/my/won` | Access cookie | Query: `page` (default 1) | Auctions won by the signed-in user, 8 per page. |
| `GET /api/auctions/my/participated` | Access cookie | Query: `page` (default 1) | Auctions where the user has bid, 8 per page. |
| `POST /api/auctions` | Access cookie | JSON: `title`, `description`, `startingPrice`, `startTime`, `endTime`, `category`, `images` | Creates an auction for the signed-in seller. Requires 4–6 images, starting price ₹250–₹10,00,000, start at least 15 minutes ahead, and duration from 10 seconds to 23 hours. |
| `POST /api/auctions/upload-images` | Access cookie | Multipart file field: `image` | Uploads one image to Cloudinary and returns `{ url, publicId }`. Multer's file-size limit is 5 MB. |
| `GET /api/auctions/:id` | Optional | Path: auction ID | Returns auction and public seller details. A cancelled auction is hidden from everyone except its seller. |
| `GET /api/auctions/:id/bids` | Optional | Query: `limit` (default 3, range 1–6) | Returns the newest bids and public bidder details. |
| `PATCH /api/auctions/:id` | Access cookie | JSON: one or more of `title`, `description`, `category` | Seller-only detail edit. Ended and cancelled auctions cannot be edited. |
| `PATCH /api/auctions/:id/price` | Access cookie | JSON: `startingPrice` | Seller-only starting-price reduction, whole number ₹250–₹10,00,000. Cannot be raised; an active auction with bids cannot be reduced. |
| `PATCH /api/auctions/:id/timing` | Access cookie | JSON: `startTime`, `endTime` | Seller-only rescheduling for upcoming auctions; start must be at least 15 minutes ahead and changes are blocked in the final 5 minutes before start. |
| `PATCH /api/auctions/:id/images` | Access cookie | JSON: `images` array of `{ url, publicId }` | Seller-only image replacement while upcoming and more than 5 minutes from start. Requires 4–6 valid, unique public IDs; removed Cloudinary images are deleted. |
| `PATCH /api/auctions/:id/cancel` | Access cookie | No body required | Seller can cancel an active auction with no bids, or an upcoming auction during its final 5 minutes before start. |
| `DELETE /api/auctions/:id` | Access cookie | No body required | Seller can delete only an upcoming auction more than 5 minutes before start and with no bids. Associated Cloudinary images are removed. |
| `POST /api/auctions/:id/bid` | Access cookie | JSON: `amount` (whole-number bid) | Places a server-validated bid. Auction must be active and open, bidder cannot be seller, bid must meet minimum, and wallet must have sufficient balance. Returns the saved bid and updated auction. |

For the first bid, the minimum is the starting price. Later bids must be at least the current price plus `ceil(startingPrice × 1%)`. A bid is recorded only after the server transaction succeeds.

### Users, dashboard, and wallet — `/api/users`

| Method and path | Auth | Request | Result |
|---|---|---|---|
| `PUT /api/users/profile/picture` | Access cookie | Multipart file field: `profilePicture` | Uploads a profile image to Cloudinary, updates the user, and removes the previous image when present. |
| `PATCH /api/users/profile` | Access cookie | JSON: optional `fullName`, `username` | Updates those profile fields. Email/password are not editable here. Username must be 3–30 letters, numbers, or underscores and unique. |
| `GET /api/users/seller/:username` | Optional | Path: username | Public seller profile and auction counts. Does not expose email or wallet data. |
| `GET /api/users/dashboard/stats` | Access cookie | None | Buyer/seller counts, recent activity, and clearly labeled estimated auction values. |
| `GET /api/users/wallet/balance` | Access cookie | None | Signed-in user's wallet balance. |
| `GET /api/users/wallet` | Access cookie | Query: `page` (default 1) | Balance and transaction history, 10 transactions per page. |

### Admin wallet management — `/api/admin`

Both endpoints require a valid access cookie **and** an account with `isAdmin: true`.

| Method and path | Request | Result |
|---|---|---|
| `POST /api/admin/wallet/credit` | JSON: `userId`, positive whole-number `amount`, optional `description` (up to 200 characters) | In one database transaction, increases the wallet and creates a `CREDIT` transaction. |
| `POST /api/admin/wallet/debit` | JSON: `userId`, positive whole-number `amount`, optional `description` (up to 200 characters) | In one database transaction, checks funds, decreases the wallet, and creates a `DEBIT` transaction. Rejects insufficient balance. |

These are administrative wallet adjustments, not payment gateway operations.

### StateSync workspace — `/api/workspace`

All workspace routes require an access cookie. The server derives the workspace owner from the authenticated user; the client cannot choose another user's ID.

| Method and path | Request | Result |
|---|---|---|
| `GET /api/workspace` | None | Gets the user's workspace or creates an empty one. Returns `{ id, version, state, updatedAt }`. |
| `GET /api/workspace/status` | None | Returns current version and update time; returns version `0` and `updatedAt: null` if no workspace exists. |
| `GET /api/workspace/operations?since=N` | Query: non-negative integer `since` | Returns up to 200 operations applied after version `N`, ordered by server-applied version. |
| `POST /api/workspace/sync` | JSON `{ operations: [...] }` | Applies 1–50 validated operations; request is limited to 128 KB. Returns server version/state and per-operation results. |
| `DELETE /api/workspace/state` | JSON `{ deviceId }` | Clears workspace state, records the clear operation, and broadcasts the new state to this user's workspace room. |

Each operation includes `operationId`, `deviceId`, `type`, `payload`, and non-negative `baseVersion`. IDs must be non-empty and at most 128 characters. Payloads are restricted to the workspace schema; they cannot contain credentials, admin flags, or wallet balances. Auction draft image references must be Cloudinary URLs.

---

## Socket.IO events

The browser connects to the same origin with credentials. The server authenticates the handshake using the `accessToken` HTTP-only cookie and rejects missing, expired, or invalid tokens.

### Client to server

| Event | Data | Purpose |
|---|---|---|
| `joinListing` | None | Subscribe to listing-level auction changes. |
| `leaveListing` | None | Leave the listing room. |
| `joinAuction` | Auction ID string | Join the selected auction room. |
| `leaveAuction` | Auction ID string | Leave the selected auction room. |
| `joinWorkspace` | None | Join the authenticated user's private workspace room. |
| `leaveWorkspace` | None | Leave the authenticated user's workspace room. |

The workspace room is derived from the verified socket identity, not from a user ID supplied by the browser.

### Server to client

| Event | Data / purpose |
|---|---|
| `newBid` | The saved bid and updated auction snapshot for viewers in that auction room. |
| `auctionPriceChanged` | `{ auctionId, currentPrice }` for listing/detail price refresh. |
| `auctionDetailsUpdated` | Updated title, description, and category. |
| `auctionPriceUpdated` | Updated starting/current price after a seller price change. |
| `auctionTimingUpdated` | Updated start and end times. |
| `auctionImagesUpdated` | Updated auction image references. |
| `auctionStatusChanged` | Auction ID and new status, including scheduler-driven changes. |
| `workspaceUpdated` | `{ version, state, sourceDeviceId, results }` sent to the same user's workspace room. |
| `auctionError` | String explaining an invalid/missing auction room request. |
| `workspaceError` | String for a workspace subscription authentication problem. |

The frontend removes page-level listeners when leaving the relevant page. Socket.IO provides live updates; REST endpoints remain the source of persisted data.

---

## Database model summary

The Prisma schema is the source of truth in `backend/prisma/schema.prisma`.

| Model | What it stores |
|---|---|
| `User` | Profile, email, password hash, refresh-token record, admin flag |
| `Wallet` | One wallet and balance per user |
| `WalletTransaction` | Credit/debit audit entries |
| `Auction` | Listing fields, times, status, category, image JSON, seller, optional winner |
| `Bid` | Bid amount, bidder, auction, creation time |
| `Workspace` | One JSON workspace state and monotonic server version per user |
| `WorkspaceOperation` | Operation ID, device, patch, base/applied versions, timestamp |

PostgreSQL stores marketplace and server workspace state. IndexedDB stores local browser caches, workspace snapshots, and pending operations. They serve different purposes and are not interchangeable.

---

## Installation and local development

### Requirements

- Node.js and npm.
- PostgreSQL.
- Cloudinary credentials if image uploads are to be tested.

### Install dependencies

Run from the repository root in PowerShell:

```powershell
npm --prefix backend install
npm --prefix frontend install
```

### Configure the backend

Create a private `backend/.env` file. Do not commit real credentials.

```dotenv
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173
DATABASE_URL=postgresql://<user>:<password>@localhost:5432/<database>
ACCESS_TOKEN_SECRET=<long-random-secret>
REFRESH_TOKEN_SECRET=<different-long-random-secret>
CLOUDINARY_CLOUD_NAME=<cloud-name>
CLOUDINARY_API_KEY=<api-key>
CLOUDINARY_API_SECRET=<api-secret>
```

`PORT=5000` matches the current Vite proxy. The backend falls back to port `3000` if `PORT` is omitted, while `frontend/vite.config.ts` currently proxies API and Socket.IO traffic to port `5000`. If you choose a different backend port, change the Vite proxy target to match it.

Set `CLIENT_URL` to the browser origin used by Vite. If Vite selects another port because `5173` is busy, update `CLIENT_URL` accordingly.

`DATABASE_URL` must point to a database you control. Use a separate database for development and tests; never use production data for destructive tests.

### Start the application

Use two terminals:

```powershell
npm --prefix backend run dev
```

```powershell
npm --prefix frontend run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`.

The frontend uses the same-origin `/api` path and relies on the Vite proxy during local development. Socket.IO is proxied separately with WebSocket support.

### Database and seed data

Apply database changes using the repository's configured Prisma workflow and the correct local database. A guarded development seed is documented in [backend/SEEDING.md](backend/SEEDING.md). It requires explicit development confirmation and a loopback database host. Review the seed instructions and target before running it; do not run it against production or shared customer data.

---

## Scripts and checks

### Frontend

| Command | Purpose |
|---|---|
| `npm --prefix frontend run dev` | Start Vite development server. |
| `npm --prefix frontend run build` | Type-check and create production build. |
| `npm --prefix frontend run lint` | Run Oxlint. |
| `npm --prefix frontend test` | Run Node-based frontend tests. |
| `npm --prefix frontend run preview` | Preview the production build locally. |

### Backend

| Command | Purpose |
|---|---|
| `npm --prefix backend run dev` | Start Express with `tsx watch`. |
| `npm --prefix backend run build` | TypeScript build. |
| `npm --prefix backend run db:seed` | Run guarded development seed; read `backend/SEEDING.md` first. |

The backend package does not currently define a general `test` script. StateSync integration and Socket.IO test files live under `backend/src/workspace/`; run them only with an isolated test database and server. Some suites create or clear workspace/user fixtures.

Frontend tests cover focused helpers such as signup payload mapping, auction-draft step conversion, and sync dependency policy. They are not a substitute for browser-based end-to-end testing.

---

## Security notes

- Passwords are bcrypt-hashed; password hashes and refresh tokens are omitted from normal user responses.
- Access and refresh tokens are HTTP-only cookies, not browser localStorage values.
- Protected API routes authenticate the cookie; admin wallet routes additionally check `isAdmin`.
- Socket.IO authenticates its handshake from the access-token cookie.
- Workspace state is owned by the authenticated server-side user ID; workspace payloads reject protected credential/authorization fields.
- Workspace operation IDs prevent a repeated operation from being applied twice.
- Uploaded files have a 5 MB Multer limit and are sent to Cloudinary.
- Keep `.env` files and secrets out of source control and logs.
- Use only local/isolated databases for seed and integration test operations.

---

## Known behavior and limitations

- No payment gateway or completed payment workflow is implemented. A bid does not itself debit the wallet.
- Dashboard sales and win totals are estimates based on auction outcomes.
- StateSync is not a general-purpose database replication system and does not sync arbitrary files or server business records.
- `baseVersion` is recorded for workspace operations, but the current service uses serialized server ordering and patch merging rather than a user-facing conflict-resolution workflow.
- Offline mode can restore previously saved workspace state and previously fetched auction cache entries; it cannot guarantee fresh server data or all route chunks after a cold start.
- A missing or invalid operation remains pending and visible as a sync failure; users may need to correct the underlying draft before retrying.
- Admin wallet management is an API capability; this route list does not imply a dedicated admin UI exists.

---

## Troubleshooting

### API or Socket.IO connection refused

1. Confirm the backend is running.
2. Confirm its `PORT` matches the target in `frontend/vite.config.ts` (currently `5000`).
3. Confirm `CLIENT_URL` matches the Vite browser origin.
4. Confirm PostgreSQL is reachable and `DATABASE_URL` points to the intended development database.
5. Restart the Vite server after changing its proxy configuration.

### Login works but a protected request fails

- Check that the browser accepts cookies for the local frontend/API origin.
- Confirm frontend and backend origins/CORS configuration agree.
- The access cookie expires after 15 minutes; the Axios interceptor attempts a refresh using the refresh cookie.
- A Socket.IO handshake requires a valid access cookie. Check its connection error separately from REST API status.

### Image upload fails

- Confirm all three Cloudinary environment variables are set.
- Confirm the selected file is within the 5 MB upload limit.
- Check backend logs for the Cloudinary failure; a failed upload is not a saved auction image.

### StateSync stays pending or reports failure

- Check browser connectivity and the status banner's error message.
- Retry when online. Pending operations are retained until the server confirms them as accepted or duplicate.
- Check that the operation payload meets the workspace schema, including the supported auction draft step range and Cloudinary image URL restrictions.
- Do not manually move legacy unscoped IndexedDB operations into another user's queue.

---

## License

No license is declared here. Add a project license file and update this section if the repository owner chooses to publish one.

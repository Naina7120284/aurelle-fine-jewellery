# Aurelle Fine Jewellery

A full-stack jewellery store assignment with a responsive storefront, JavaScript Worker API and persistent SQLite database. The sample catalogue includes three products each in gold, silver and diamond. Product imagery is generated for the demo. The second view on each sample product is a detail crop. Administrators can upload up to six photographs per product.

Read [CLAUDE_HANDOFF.md](CLAUDE_HANDOFF.md) for the design system, screen and API maps, motion specifications, and a copy-ready review prompt.

## Run locally in VS Code

Extract the ZIP and open the extracted project folder in VS Code. Install Node.js 24 or newer, open **Terminal → New Terminal**, and check that `node -v` reports v24 or higher. No npm install or external database setup is required.

```bash
npm start -- --host 127.0.0.1
```

Open http://127.0.0.1:3000. If PowerShell blocks `npm.ps1`, run `npm.cmd start -- --host 127.0.0.1` instead. Stop the server with Ctrl+C. For another port, append `--port 3001` and open http://127.0.0.1:3001. The app creates and seeds `aurelle.sqlite`. Uploaded images are saved under `uploads/`. Set `DATABASE_PATH` and `UPLOAD_PATH` to retain these on a persistent volume.

| Account | URL | Email | Password |
| --- | --- | --- | --- |
| Shopper | /account | shopper@aurelle.test | AurelleShop!26 |
| Administrator | /admin | admin@aurelle.test | AurelleAdmin!26 |

These are disposable demo accounts. For a fresh deployment that will have external visitors, provide your own `ADMIN_EMAIL` and `ADMIN_PASSWORD` before the first API request. Changing the settings after an existing database has been seeded does not rotate its password. Keep this demo private if using the sample administrator account.

## Suggested demonstration

1. Browse the three collections. Try search, price filtering and sorting.
2. Open a piece, switch images, sign in, save it to the wishlist and add it to the bag.
3. Check out with sample Indian delivery details. Try a declined demo payment, then approve from Order History.
4. Sign in to /admin. Add a sample product with an uploaded image, edit its price and delete it from the storefront. Edit either collection name, description or image.
5. Move the test order from Paid to Processing, Shipped and Delivered. See its customer and the monthly sales report. View the updated order as the shopper.

## Payments

The built-in simulator works without external credentials. To use Razorpay test checkout, set the server-side `RAZORPAY_KEY_ID` (starting with `rzp_test_`) and `RAZORPAY_KEY_SECRET`.

For real payments, you must own and activate a Razorpay merchant account and complete its business/KYC checks. Configure automatic capture, then set these as server-side environment variables on your HTTPS production host: `RAZORPAY_MODE=live`, `RAZORPAY_KEY_ID` (starts with `rzp_live_`), and `RAZORPAY_KEY_SECRET`. Also set `PUBLIC_ORIGIN` to the exact public HTTPS origin. Never put the secret in browser code, a committed `.env` file, or a public ZIP. Configure the storefront's HTTPS URL in Razorpay and enable the payment methods in the Razorpay Dashboard. Standard Checkout can offer credit/debit cards, UPI, netbanking, wallets and EMI; additional methods (such as cardless EMI, bank transfer or pay-later) may need approval/integration, and what customers see depends on your merchant activation and eligibility. See the official [Razorpay payment-method list](https://razorpay.com/docs/payments/payment-methods/). Review product prices, shipping, tax, refund and cancellation policies and replace demo admin credentials before opening the store. An incomplete live setup disables checkout. Pending test orders cannot resume through a live gateway. The local simulator and Razorpay test mode do not charge real money; do not use live keys on an unsecured local HTTP address.

Razorpay's hosted checkout collects payment details. The server sets the order total in INR paise and verifies the signed callback and captured payment against the order. An interrupted return can be checked from **Order history**. The automated live-mode test uses a mocked gateway. It never sends a payment to Razorpay.

Customers can add, edit, and remove saved delivery addresses under **My account**, or add and select them during checkout. Orders store a delivery address snapshot.

[Razorpay Standard Web Checkout documentation](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/)

## Deploy

A public address requires a web host. To use your own domain, connect a hostname you control in the host’s domain settings and add the DNS records it supplies. Localhost is only reachable from your computer. The ZIP starts with a fresh local demo database.

**Node and SQLite**. Use Node.js 24 on a host with a persistent volume. Run `npm start` from the project root and set `PORT` as required by the host. Terminate HTTPS at the proxy and set `PUBLIC_ORIGIN` to the exact HTTPS origin to enforce same-origin writes and Secure cookies. Keep the database and uploads on the persistent volume.

**Worker**. Run `npm run build` and deploy `dist/server/index.js` as the Worker module. Bind a D1 database as `DB` and an R2 bucket as `BUCKET`. Apply `drizzle/0000_store.sql` before serving requests, or use the Sites deployment archive with its packaged migration metadata. Set the admin and optional payment variables through the host's secret settings.

## Architecture and verification

- `public/` holds the storefront, styling, browser-side routing and assets. The bag is stored locally. The signed-in wishlist and order history are persisted in the database.
- `worker/index.js` provides JSON APIs for authentication, catalogue, wishlist, orders, payment and admin operations. Write requests require the same origin. Passwords are salted and hashed, session tokens are stored as digests, and admin actions require an administrator role.
- `drizzle/0000_store.sql` defines categories, products, users, sessions, wishlists and orders. Orders keep line items and server-calculated prices as snapshots. Product deletion hides the listing while preserving past orders.
- `scripts/local.mjs` adapts the same Worker API to Node HTTP, SQLite and local image files.
- `npm test` runs the database-backed assignment smoke test.

# Digital Khata — Neighbourhood Retail (PS-02)

Digital Khata is a mobile-first credit ledger and WhatsApp order assistant for Kolkata kirana stores, Burrabazar wholesalers, and home kitchens. Built for the Studio1 Buildathon (PS-02) using **Express + TypeScript**, **SQLite (`better-sqlite3`)**, **Gemini (`@google/genai`)**, **Geniffy (`geniffy`)**, and **React + Vite + Tailwind CSS**.

## Where Geniffy Is Used

Every Geniffy SDK call is isolated inside [`server/memory.ts`](server/memory.ts). Nothing else in the codebase talks to Geniffy directly. If `GENIFFY_API_KEY` is unset, [`server/memory.ts`](server/memory.ts) transparently falls back to a space-isolated local JSON adapter behind the exact same interface so the server can still boot and be tested.

| `server/memory.ts` function | Geniffy SDK call | Called by routes / modules |
| --- | --- | --- |
| [`space_for(shopId, customerId)`](server/memory.ts) | `client.space("shop_<shop>_cust_<id>")` | Used by all memory functions and [`GET /api/memory/:customerId`](server.ts) |
| [`recall(shopId, customerId, cue)`](server/memory.ts) | `mem.briefing({ cue })` | [`POST /api/orders/draft`](server.ts), [`POST /api/reminders/draft`](server.ts) |
| [`remember(shopId, customerId, text)`](server/memory.ts) | `mem.memories.add(...)` | [`POST /api/orders/confirm`](server.ts), [`POST /api/payments`](server.ts), [`POST /api/memory/:customerId`](server.ts), [`seedDemoShop`](server/seed.ts) |
| [`correct(shopId, customerId, memoryId, text)`](server/memory.ts) | `mem.memories.correct(id, text)` | [`POST /api/orders/confirm`](server.ts), [`POST /api/payments`](server.ts), [`seedDemoShop`](server/seed.ts) |
| [`context(shopId, customerId)`](server/memory.ts) | `mem.contextFull(...)` & `mem.memories.list(...)` | [`GET /api/memory/:customerId`](server.ts) |
| [`forget(shopId, customerId)`](server/memory.ts) | `client.forgetSpace(spaceName)` | [`DELETE /api/customers/:customerId`](server.ts), [`seedDemoShop`](server/seed.ts) |
| [`waitForSource(shopId, customerId, sourceId)`](server/memory.ts) | `mem.sources.wait(id)` | [`tests/memory.test.ts`](tests/memory.test.ts) |

## Running the App

1. Copy `.env.example` to `.env` and set your keys:
   - `GEMINI_API_KEY` — Gemini API key for server-side order parsing and reminder drafting
   - `GENIFFY_API_KEY` — Geniffy API key for persistent per-customer memory spaces
   - `SHOP_ID` — Defaults to `"sharma_store"`
2. Install dependencies and start the server:
   ```bash
   npm install
   npm run dev
   ```
3. Run the Geniffy memory smoke test:
   ```bash
   npm test
   ```

## 3-Step Demo Script

1. **Save (Order & Half Payment):** Click **Load demo data** on the **Today** tab (or confirm an order for **Rina Das** on **Orders** and record a half payment on **Customers**). Rina Das has `₹450` pending due in SQLite and her items/dues saved in her isolated Geniffy space (`shop_sharma_store_cust_rina_das`).
2. **Return:** Restart the server (`Ctrl+C` and `npm run dev`) or open the app in a fresh browser session. SQLite and Geniffy retain all orders, dues, and customer memories.
3. **Retrieve & Continue:** Go to the **Orders** tab, select **Rina Das**, type `"same as last time"` (or `"same as last week, plus 2 kg atta"`), and click **Draft order from memory**. The server calls `recall()` before Gemini drafts the order, auto-fills her items, and flags her **₹450 pending** due in the coral warning banner.

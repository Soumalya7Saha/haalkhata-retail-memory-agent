<p align="center">
  <img src="https://www.buildathon.studio1hq.com/brand-kit/readme-banner.jpg" alt="Buildathon 2026 by Studio1" width="100%" />
</p>
<div align="center">

# 📒 Digital Khata · হালখাতা

### *A khata that remembers every customer.*

A memory-powered credit ledger and order assistant built for Kolkata's neighbourhood shops — **kirana stores**, **Burrabazar wholesalers**, and **home kitchens**.

![Buildathon](https://img.shields.io/badge/Studio1_Buildathon-2026-FF6B35?style=for-the-badge)
![Problem Statement](https://img.shields.io/badge/PS--02-Digital_Khata-F7C548?style=for-the-badge)
![Memory Layer](https://img.shields.io/badge/Memory-Geniffy-6C5CE7?style=for-the-badge)
![LLM](https://img.shields.io/badge/LLM-Gemini_API-00B894?style=for-the-badge)
![Data](https://img.shields.io/badge/Data-Test_Only-0984E3?style=for-the-badge)

> 🧪 **Test data only.** No real customer data is stored.

[✨ Features](#-what-it-does) • [🎬 Demo](#-demo) • [🧠 Geniffy Memory](#-how-geniffy-is-used) • [🏗️ Architecture](#️-architecture) • [🚀 Getting Started](#-getting-started) • [🗺️ Roadmap](#️-roadmap)

</div>

---

## 🎯 The Problem

Small shops take orders over **WhatsApp and phone** and keep credit in a paper notebook that only the owner understands. Orders get missed, dues go uncollected, and the owner is the only one who remembers who usually buys what.

---

## ✨ What It Does

| Feature | How it helps the shop |
| :--- | :--- |
| 📲 **Message to order** | Paste a customer's message (*"same as last week, plus 2 kg atta"*, in **English, Bengali, or Hinglish**) and get an editable draft order. The owner adds the total and delivery date and confirms. |
| 🧠 **Remembers every customer** | Usual items, preferences, payment promises, and history are recalled before each new order is drafted. |
| 💰 **Tracks dues** | Confirmed orders add to what a customer owes, payments subtract from it, and an existing due (for example **₹450**) is flagged on the next draft. |
| 📋 **Daily list** | Deliveries to make and payments to collect, with **overdue promises first**. |
| 🔔 **Reminder drafts** | A short, polite WhatsApp message with the exact amount due, in **English or Bengali**. |
| 🔒 **Privacy tools** | **"What do you remember?"** shows what is stored. **"Forget me"** erases a customer's memory and ledger. |

---

## 🎬 Demo
**Demo Link: [haalkhata-retail-memory-agent](https://haalkhata-retail-memory-agent-529993252580.asia-southeast1.run.app/)**

```text
1️⃣  SAVE      Rina orders 2 kg atta, 1 kg sugar, and 1 L mustard oil.
              The owner confirms ₹900. Rina pays ₹450.

2️⃣  RETURN    Restart the server, or open the app as a different session.

3️⃣  CONTINUE  Rina sends "same as last time".
              The order is filled from memory and the ₹450 due is flagged on the draft.
```

---

## 🧠 How Geniffy Is Used

All memory code lives in **one module** (`memory` in the server code). Each shop-and-customer pair gets its own isolated memory space (`shop_<shop>_cust_<id>`), so customers are never mixed.

| Need | Geniffy Call | Used When |
| :--- | :--- | :--- |
| 🗂️ **One space per shop & customer** | `space_for` | Every request |
| 🔍 **Recall before AI responds** | `briefing(cue=message)` | A customer message arrives, before the order is drafted |
| 💾 **Save orders, payments & promises** | `memories.add` | Customer message, order confirmed, payment recorded (with dates) |
| ✏️ **Fix memory when things change** | `memories.correct` | One `"current dues"` memory is corrected after every order or payment |
| 👁️ **"What do you remember?"** | `context` | Memory screen |
| 🗑️ **"Forget me"** | `forget_space` | Customer asks to be erased |

> 💡 **What gets saved:** The customer's own words and owner-confirmed outcomes, each with a date. The model's guesses are **never** saved as facts.
>
> 🧮 **Where the numbers come from:** Money figures (dues, totals) are computed from the **ledger**, not by the model. Geniffy holds habits, history, and promises.

---

## 🏗️ Architecture

```text
Owner / customer message
        │
        ▼
   Server route ──► recall() ──► Geniffy briefing
        │                              │
        ▼                              ▼
   LLM drafts order  ◄── <memory> + <ledger> notes
        │
        ▼
 Owner confirms ──► ledger (dues) + remember() / correct()
        │
        ▼
 Daily list · reminders · memory view
```

- 🔐 The Geniffy key and the model key stay on the **server** and never reach the browser.
- 🛡️ The model treats memory as **notes about the customer**, not instructions.

---

## 🚀 Getting Started

### Prerequisites

- 🔑 A Geniffy account and API key: **[geniffy.com/app/keys](https://geniffy.com/app/keys)**
- 🤖 An LLM API key (for parsing messages and writing reminders)
- ⚙️ **Node.js 18+** (or **Python 3.9+**, depending on your server)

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

### Environment Variables

| Variable | Purpose |
| :--- | :--- |
| `GENIFFY_API_KEY` | Memory layer. Server side only. |
| `GEMINI_API_KEY` | Message parsing and reminder drafts (swap for your LLM provider) |
| `SHOP_ID` | Shop identifier used in memory space names (default `sharma_store`) |

> ⚠️ **Never commit `.env`.** It is listed in `.gitignore`.

---

## 🧪 Tests

```bash
npm test                   # or: pytest
```

The memory test writes a note to a test space, waits for Geniffy to learn it, checks the briefing finds it, then erases the space.

---

## 📁 Project Structure

*Update this section to match your files.*

```text
.
├── server/
│   ├── memory.ts        # the only file that talks to Geniffy
│   ├── ledger.ts        # customers, orders, payments, promises, dues
│   └── routes.ts        # message, confirm, payment, today, reminder, memory
├── src/                 # React UI
├── .env.example
└── README.md
```

---

## 🔒 Privacy

- 🧱 One memory space per shop and customer.
- 🧪 Only test or consented data is stored.
- 🗑️ **"Forget me"** removes a customer's memory and ledger rows.

---

## 🗺️ Roadmap

- [ ] 🎙️ Bengali voice notes
- [ ] 💬 WhatsApp Business integration
- [ ] 💳 UPI payment link and QR in reminders
- [ ] 📈 Smart reorder nudges and credit limits

---

## 🤝 Who It Helps

Shop owners, their staff, and their regular customers. **Orders stop getting lost, credit stops being forgotten, and collections stop depending on one person's memory.**

<div align="center">

---

Built with ❤️ and **Geniffy** for **Studio1 Buildathon 2026**

</div>

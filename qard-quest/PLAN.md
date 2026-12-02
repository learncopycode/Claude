# Qard Quest: product and build plan

An interest-free (qard hasan) student loan fund. Donors lend at least $100 into a pooled fund and don't expect it back. Verified students borrow for tuition and repay the same amount, with no extra charges, and that money goes to the next student. After 10 years a donor can claim their principal back. If they haven't claimed it 6 months after maturity, it becomes sadaqah for a mosque project or orphan care. There is also a separate monthly orphan-sponsorship section.

`index.html` in this folder is a clickable prototype of the full loop, with simulated data and a demo clock.

---

## 1. Recommended method: a pooled revolving fund with per-dollar attribution

Don't run it as peer-to-peer matching (donor A funds student B directly). That breaks down when a student defaults, when one donor wants to exit, or when amounts don't line up. Run it as **one pooled fund with attribution**:

- Each donation is a **qard unit** with an ID, an amount, a maturity date and an "if unclaimed" choice.
- When a student is funded, the money is drawn FIFO from the oldest qard units with cash available. Each draw is recorded as `LEND (unit → student, amount)`.
- Each repayment is split pro-rata back to the units that funded that student (`REPAY`). The money becomes available again and is re-lent (`LEND`, round 2, 3, …).
- So every donor can see **exactly where their $X is right now**: "$420 with Amina (MBBS, Cairo), $300 with Sara (Manchester), $280 in the pool waiting".
- When a unit matures and the donor claims it, pay out from its available cash first. Repayments on its outstanding loans then go to the donor instead of being re-lent. Sadaqah conversion works the same way. Nobody has to call in a student's loan early.

The prototype implements this exactly. See `donate`, `fundWaitlist`, `repay` and `exitContrib`.

### The "digital footprint"
- **Use an append-only, hash-chained ledger in your own database, not a blockchain.** Each entry stores the SHA-256 of the previous one, so any edit is detectable. The prototype's "Verify chain" button shows this.
- Publish a daily **Merkle root** of the ledger publicly, or anchor it on a public chain for a few cents. This gives the tamper-evidence of a blockchain without putting student data, fees or gas costs on-chain.
- The public ledger shows pseudonymous donors (`Donor·7F3A`) and first name + initial for students. Full identities are visible only to the person themselves and to auditors.

## 2. Legal and Shariah structure (do this before writing production code)

1. **Register a charity / non-profit**: 501(c)(3) in the US, CIO in the UK, or the equivalent where you're based. The fund holds the money, not individuals.
2. **Shariah advisory board**: get a written fatwa on the model, especially:
   - That the donor's "qard" is a loan to the *fund* (not to a specific student), and is reclaimable after 10 years.
   - Whether donors can claim tax relief. Many jurisdictions treat a reclaimable loan as **not** tax-deductible. A common solution is two products: *Qard* (reclaimable, not deductible) and *Waqf/Sadaqah to the fund* (permanent, deductible).
   - Default handling: forgiving genuinely unable students (Quran 2:280) and how losses are shared across units.
   - No late fees. If you want a deterrent, a late payment pledge goes to charity, never to the fund. Many scholars still prefer nothing.
3. **Lending licence check**: interest-free education lending is exempt from consumer-credit licensing in some places and not others. Get a lawyer's opinion for each country you lend in.
4. **Loan agreement**: a simple signed qard contract per student, with the repayment schedule, hardship/pause rights and witnesses, as required for debts (2:282).

## 3. Payments

| Method | Use it? | Provider suggestion | Notes |
|---|---|---|---|
| Card (credit/debit) | **Yes, launch** | Stripe (non-profit pricing) | Easiest conversion. Offer "cover the fee". |
| Apple Pay / Google Pay | **Yes, launch** | Stripe | Biggest mobile conversion lift. |
| Bank transfer | **Yes, launch** | Stripe ACH / Plaid (US), GoCardless or Open Banking (UK/EU), SEPA | Lowest fees. Push for large qards. |
| Recurring | **Yes** | Stripe Billing | Orphan sponsorship and student repayments (autopay). |
| Crypto | **Later, stablecoins only** | Coinbase Commerce, or The Giving Block for non-profits | Accept USDC/USDT and **convert to USD on receipt**. Volatile coins create Shariah (gharar) and accounting problems. |
| Local rails for students | **Yes** | Wise, M-Pesa, JazzCash/Easypaisa, bKash, Flutterwave/Paystack | Students in Africa and South Asia often can't repay in USD by card. |

**Disbursement: always pay the university directly** (Wise Business or a bank wire against the fee invoice), never cash to the student. This is the biggest misuse control you have.

Keep money movement in a regulated processor. The app only stores processor IDs and ledger entries.

## 4. Student verification and repayment

**Application** (built in the prototype): admission letter or enrolment certificate, fee invoice, ID, amount, grace period, monthly commitment (the plan must finish within 120 months), a written "how I'll repay", a community reference and a pledge.

**Verification pipeline:**
1. Automated: ID/KYC (Persona, Onfido or Sumsub), sanctions screening (required for charities sending money abroad), document OCR.
2. Human: email or call the university registrar to confirm admission and fees. Call the reference.
3. Committee approval, logged on the ledger as a non-monetary event.
4. Once a year: proof of continued enrolment and transcripts while studying.

**Repayment design (what drives people to repay):**
- Grace period until graduation plus 6 months, then autopay.
- No fees, ever. Offer **hardship pauses** in the app. People who can't pay go quiet out of shame, and a no-questions pause keeps them engaged.
- Reminders before the due date, not after.
- **Show the borrower who their repayment funds next**: "Your $75 this month is going to Fatima's nursing fees in Kenya." This is the strongest motivator in the whole app.
- Streaks, a "Pay It Forward" badge on completion, and an invitation to become a donor with a public "alumni donor" tag.
- Optional: a guarantor or community sponsor (masjid, family) for larger loans.
- Expect defaults. Hold a small **loss reserve** (a voluntary sadaqah fund, or a takaful-style mutual pot) so individual donors' units aren't wiped out.

## 5. Orphan sponsorship
- Partner with established orphan-care NGOs. Don't run orphanages. The partner uploads photos, stories and receipts through a partner portal.
- Updates every quarter: a photo, a story, school report, health, and a spending breakdown.
- **Child safeguarding policy**: consent from the guardian, no exact locations, no surnames, faces only with consent, no direct messaging between sponsors and children, and moderation of all uploads.
- Monthly recurring billing via Stripe. If a sponsor stops, the child is moved to a "needs a sponsor" pool, never dropped.

## 6. Gamification (in the prototype)
- **Levels**: Seed → Sprout → Sapling → Date Palm → Oasis → Pillar of the Ummah. XP comes from giving, students reached, sponsorship months and the borrower's own repayments.
- **Quests and badges**: First Qard, Ripple ×3/×10, Recirculator, Guardian, Steady Hand, Pay It Forward, Decade Keeper, Sadaqah Jariyah, Community Builder.
- **The "ripple" counter** is the headline metric: how many students one qard has educated as it keeps cycling.
- Notifications on every movement of the donor's money ("Your qard was just re-lent to Musa, MBBS Ibadan").
- Keep it dignified. Compete on **community goals** (e.g. "Ramadan: fund 100 students", or a masjid leaderboard) rather than ranking individual donors publicly, since many prefer to give secretly (2:271). Make leaderboards opt-in and anonymous by default.
- Seasonal campaigns: Ramadan, Dhul Hijjah, and graduation season (alumni stories).

## 7. The 10-year maturity flow
- Notify at 12, 6 and 1 month before maturity, then monthly during the 6-month claim window.
- Options: **Claim it back**, **Give it as sadaqah now**, or **Roll over for another 10 years**. Rollover is not in the prototype but worth adding.
- If unclaimed, convert to the sadaqah choice made at donation time. Record it on the ledger, and send the donor a report with a photo of the mosque or orphan project it funded.
- Collect an heir or next-of-kin contact at donation time. Death within 10 years is a real case, and the claim right passes to their estate.

## 8. Suggested tech stack
- **App**: React Native (Expo) for iOS and Android, plus Next.js for web and the admin portal. One TypeScript codebase.
- **Backend**: Postgres (the ledger table is append-only and enforced by DB permissions), Node or NestJS API, Supabase or AWS.
- **Auth**: email/phone plus passkeys. Separate roles for donor, student, partner, reviewer, admin and auditor.
- **Payments**: Stripe (cards, wallets, ACH, Billing), Wise (disbursement), Coinbase Commerce (stablecoins, phase 2).
- **KYC**: Persona, Onfido or Sumsub. **Storage**: S3 with encryption for documents. **Notifications**: OneSignal or FCM plus email (Postmark).
- **Audit**: yearly external financial audit and Shariah audit, published in the app.

## 9. Build phases
1. **MVP (3–4 months)**: web app, card/wallet/bank donations, student application and manual review, direct-to-university disbursement, pooled ledger with donor tracking, repayments, basic badges. Launch with a pilot of 10–20 students at 2–3 universities.
2. **Phase 2**: mobile apps, orphan sponsorship with a partner portal, autopay and hardship pauses, quests and campaigns, public ledger with anchored roots.
3. **Phase 3**: stablecoin donations, local repayment rails, masjid/community chapters, alumni-donor program, rollover option.

## 10. Numbers to plan around
Revolving funds grow slowly. With 36-month grace periods and 5-year repayment plans, a dollar cycles roughly once every 6–8 years. So **a 10-year qard typically funds only 1–2 students per dollar** unless loans are short (diplomas, final-year fees) and growth keeps coming from new donors. Set expectations in the app honestly ("your $1,000 has helped 3 students so far") rather than promising big multipliers. Running the prototype's demo clock forward shows the demand queue outgrowing the pool. That is your fundraising message.

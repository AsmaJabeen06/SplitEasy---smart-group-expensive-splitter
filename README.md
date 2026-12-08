# Smart Group Expense Splitter

A responsive frontend project built with HTML5, CSS3, Bootstrap 5 and Vanilla JavaScript (ES6).

## Run the project
1. Extract the ZIP file.
2. Open `index.html` in a modern browser. Internet is required for the Bootstrap CDN stylesheet.
3. Add group members, then add expenses.
4. Choose equal or custom split and optionally set a tax/tip percentage.
5. Refresh the page to verify LocalStorage persistence.

## Features
- Add/remove members (members used in an expense cannot be removed).
- Add and delete expenses.
- Equal split with paise rounding adjustment.
- Custom split validation.
- Category and payer tracking.
- Paid amount, proportional share, and balance summary.
- Greedy debtor-to-creditor settlement suggestions.
- Tax/tip percentage distributed in proportion to each member's expense share.
- LocalStorage persistence and responsive Bootstrap layout.

## Sample demo
Members: Rahul, Priya, Arjun, Sneha

| Description | Amount | Paid by | Category | Split |
|---|---:|---|---|---|
| Hotel | ₹4,000 | Rahul | Stay | Equal |
| Food | ₹2,000 | Priya | Food | Equal |
| Cab | ₹1,000 | Arjun | Transport | Equal |
| Tickets | ₹1,000 | Rahul | Travel | Equal |

Expected before tax:
- Total: ₹8,000
- Share per person: ₹2,000
- Rahul: +₹3,000
- Priya: ₹0
- Arjun: -₹1,000
- Sneha: -₹2,000
- Settlement: Arjun pays Rahul ₹1,000; Sneha pays Rahul ₹2,000.

## Notes
- All business logic and calculations run in JavaScript.
- Data is stored locally in the current browser, not on a server.
- The settlement uses a greedy matching strategy that produces a compact settlement list; it is not guaranteed to find the mathematically global minimum for every possible balance combination.
- For real financial applications, calculations should use integer paise throughout.


## Dashboard output layout
The dashboard summary follows the supplied reference: two summary cards (Total Expenses and Per Person Share), an Individual Balance Summary table (Member, Paid, Share, Balance), a Final Settlement table (From, To, Amount), and a green All expenses settled status banner.


## Simple user flow
The interface is arranged vertically, one step at a time:
1. Add all group members.
2. Add each expense and choose who paid.
3. Add tax/tip only if needed.
4. Review the list of expenses.
5. Read the balance and payment instructions.

The expense form stays disabled until at least one group member has been added. Labels and instructions use plain language for first-time users. The layout is full-width and stacked rather than placing the main steps side by side.


import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  updateProfile
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  deleteDoc,
  doc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// =====================================
// FIREBASE CONFIGURATION
// =====================================

const firebaseConfig = {
  // Corrected: matches the API key shown in Firebase Console
  apiKey: "AIzaSyBUaBeAm0ZDR7FeaXY_3h8S2pxmP8UhL3k",
  authDomain: "smart-group-expensive-splitter.firebaseapp.com",
  projectId: "smart-group-expensive-splitter",
  storageBucket: "smart-group-expensive-splitter.firebasestorage.app",
  messagingSenderId: "139383156836",
  appId: "1:139383156836:web:f12a745f130d203f7faf71",
  measurementId: "G-P5E1Q1KVF8"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// =====================================
// APPLICATION DATA
// =====================================

let currentUser = null;
let members = [];
let expenses = [];
let latestResult = null;
let historyCache = [];

const $ = id => document.getElementById(id);

function money(value) {
  return "₹" + Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function toCents(value) {
  return Math.round(Number(value) * 100);
}

function fromCents(value) {
  return value / 100;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showAuthMessage(message, success = false) {
  $("authMessage").textContent = message;
  $("authMessage").style.color = success ? "#218653" : "#d04444";
}

function showMessage(message) {
  alert(message);
}

function invalidateResult() {
  latestResult = null;
  $("resultArea").innerHTML = "";
}

// =====================================
// FIRESTORE
// =====================================

function historyCollection() {
  if (!currentUser) throw new Error("Please log in first.");

  return collection(
    db, "users", currentUser.uid, "expenseRecords"
  );
}

// =====================================
// AUTHENTICATION
// =====================================

async function initializeAuthentication() {
  await setPersistence(auth, browserLocalPersistence);

  onAuthStateChanged(auth, async user => {
    currentUser = user;

    if (user) {
      $("authScreen").classList.add("hidden");
      $("appScreen").classList.remove("hidden");

      $("userEmail").textContent =
        user.displayName || user.email || "Logged in";

      members = [];
      expenses = [];
      latestResult = null;

      $("membersInput").value = "";
      $("expenseDescription").value = "";
      $("expenseAmount").value = "";
      $("taxAmount").value = "0";
      $("tipAmount").value = "0";

      $("membersList").innerHTML =
        '<p class="empty-state">Add your group members.</p>';

      $("expenseList").innerHTML =
        '<p class="empty-state">No expenses added yet.</p>';

      $("resultArea").innerHTML = "";

      $("historyStatus").textContent =
        "Loading your saved history...";

      updatePayerOptions();
      await loadHistory();

    } else {
      $("appScreen").classList.add("hidden");
      $("authScreen").classList.remove("hidden");

      members = [];
      expenses = [];
      latestResult = null;
      historyCache = [];
    }
  });
}

// =====================================
// LOGIN
// =====================================

$("loginBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!email || !password) {
    showAuthMessage("Please enter your email and password.");
    return;
  }

  try {
    showAuthMessage("Logging in...", true);

    await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

  } catch (error) {
    console.error(error);
    showAuthMessage(error.message);
  }
});

// =====================================
// CREATE ACCOUNT
// =====================================

$("signupBtn").addEventListener("click", async () => {
  const name = $("name").value.trim();
  const email = $("email").value.trim();
  const password = $("password").value;

  if (!name) {
    showAuthMessage("Please enter your name.");
    return;
  }

  if (!email || !password) {
    showAuthMessage("Please enter your email and password.");
    return;
  }

  if (password.length < 6) {
    showAuthMessage(
      "Password must contain at least 6 characters."
    );
    return;
  }

  try {
    showAuthMessage("Creating your account...", true);

    const userCredential =
      await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

    await updateProfile(userCredential.user, {
      displayName: name
    });

    $("userEmail").textContent = name;

    showAuthMessage(
      "Account created successfully!",
      true
    );

  } catch (error) {
    console.error(error);
    showAuthMessage(error.message);
  }
});

// =====================================
// GOOGLE LOGIN
// =====================================

$("googleBtn").addEventListener("click", async () => {
  try {
    showAuthMessage("Opening Google sign-in...", true);

    await signInWithPopup(auth, googleProvider);

  } catch (error) {
    console.error(error);
    showAuthMessage(error.message);
  }
});

// =====================================
// FORGOT PASSWORD
// =====================================

$("forgotBtn").addEventListener("click", async () => {
  const email = $("email").value.trim();

  if (!email) {
    showAuthMessage("Enter your email address first.");
    return;
  }

  try {
    showAuthMessage(
      "Sending password reset email...",
      true
    );

    await sendPasswordResetEmail(auth, email);

    showAuthMessage(
      "Password reset email sent. Check your inbox.",
      true
    );

  } catch (error) {
    console.error(error);
    showAuthMessage(error.message);
  }
});

// =====================================
// LOGOUT
// =====================================

$("logoutBtn").addEventListener("click", async () => {
  try {
    await signOut(auth);

  } catch (error) {
    console.error(error);
    showMessage(error.message);
  }
});

// =====================================
// ADD MEMBERS
// =====================================

$("addMembersBtn").addEventListener("click", () => {
  const names = $("membersInput").value
    .split(",")
    .map(name => name.trim())
    .filter(Boolean);

  if (!names.length) {
    showMessage("Please enter at least one member name.");
    return;
  }

  const added = names.filter(name =>
    !members.some(existing =>
      existing.toLowerCase() === name.toLowerCase()
    )
  );

  if (!added.length) {
    showMessage("These members have already been added.");
    return;
  }

  members.push(...added);

  $("membersInput").value = "";

  renderMembers();
  updatePayerOptions();
  renderCustomSplitInputs();
  invalidateResult();
});

// =====================================
// DISPLAY MEMBERS
// =====================================

function renderMembers() {
  if (!members.length) {
    $("membersList").innerHTML =
      '<p class="empty-state">No members added yet.</p>';
    return;
  }

  $("membersList").innerHTML = members.map((name, index) => `
    <div class="member-item">
      <span>👤 ${escapeHtml(name)}</span>
      <button class="remove-btn" data-remove-member="${index}">
        Remove
      </button>
    </div>
  `).join("");

  $("membersList")
    .querySelectorAll("[data-remove-member]")
    .forEach(button => {
      button.addEventListener("click", () => {
        const index = Number(button.dataset.removeMember);
        const name = members[index];

        const used = expenses.some(expense =>
          expense.paidBy === name ||
          Object.hasOwn(expense.shares, name)
        );

        if (used) {
          showMessage(
            "This member is used in an expense. Remove those expenses first."
          );
          return;
        }

        members.splice(index, 1);

        renderMembers();
        updatePayerOptions();
        renderCustomSplitInputs();
        invalidateResult();
      });
    });
}

// =====================================
// PAYER DROPDOWNS
// =====================================

function updatePayerOptions() {
  const options =
    '<option value="">Select a member</option>' +
    members.map(name => `
      <option value="${escapeHtml(name)}">
        ${escapeHtml(name)}
      </option>
    `).join("");

  $("paidBy").innerHTML = options;
  $("extraPaidBy").innerHTML = options;
}

// =====================================
// CUSTOM SPLIT INPUTS
// =====================================

$("splitType").addEventListener(
  "change",
  renderCustomSplitInputs
);

function renderCustomSplitInputs() {
  const area = $("customSplitArea");
  const container = $("customSplitInputs");

  if ($("splitType").value !== "custom" || !members.length) {
    area.classList.add("hidden");
    container.innerHTML = "";
    return;
  }

  area.classList.remove("hidden");

  container.innerHTML = members.map(name => `
    <div class="custom-row">
      <label>${escapeHtml(name)}</label>
      <input
        type="number"
        min="0"
        step="0.01"
        data-custom-share="${escapeHtml(name)}"
        placeholder="₹ 0.00"
      >
    </div>
  `).join("");
}

// =====================================
// ADD EXPENSE
// =====================================

$("addExpenseBtn").addEventListener("click", () => {
  const description = $("expenseDescription").value.trim();
  const amount = Number($("expenseAmount").value);
  const paidBy = $("paidBy").value;
  const splitType = $("splitType").value;

  if (!members.length) {
    showMessage("Please add group members first.");
    return;
  }

  if (!description) {
    showMessage("Please enter an expense description.");
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    showMessage("Enter a valid amount greater than zero.");
    return;
  }

  if (!paidBy || !members.includes(paidBy)) {
    showMessage("Please select who paid.");
    return;
  }

  const amountCents = toCents(amount);
  const shares = {};

  if (splitType === "equal") {
    const each = Math.floor(
      amountCents / members.length
    );

    let remaining = amountCents;

    members.forEach((name, index) => {
      const share =
        index === members.length - 1
          ? remaining
          : each;

      shares[name] = fromCents(share);
      remaining -= share;
    });

  } else {
    const inputs = [
      ...$("customSplitInputs").querySelectorAll(
        "[data-custom-share]"
      )
    ];

    members.forEach(name => {
      const input = inputs.find(
        item => item.dataset.customShare === name
      );

      const value = Number(input?.value || 0);

      if (!Number.isFinite(value) || value < 0) {
        shares[name] = NaN;
      } else {
        shares[name] = fromCents(toCents(value));
      }
    });

    if (
      Object.values(shares).some(
        value => !Number.isFinite(value)
      )
    ) {
      showMessage("Custom split amounts cannot be negative.");
      return;
    }

    const customTotal = Object.values(shares)
      .reduce(
        (sum, value) => sum + toCents(value),
        0
      );

    if (customTotal !== amountCents) {
      showMessage(
        `Custom split total must equal ${money(amount)}.`
      );
      return;
    }
  }

  expenses.push({
    id: Date.now() + Math.random(),
    description,
    amount: fromCents(amountCents),
    paidBy,
    splitType,
    shares
  });

  $("expenseDescription").value = "";
  $("expenseAmount").value = "";
  $("splitType").value = "equal";

  renderCustomSplitInputs();
  renderExpenses();
  invalidateResult();
});

// =====================================
// DISPLAY EXPENSES AS A TABLE
// =====================================

function renderExpenses() {
  if (!expenses.length) {
    $("expenseList").innerHTML =
      '<p class="empty-state">No expenses added yet.</p>';
    return;
  }

  $("expenseList").innerHTML = `
    <div class="expense-table-wrapper">
      <table class="expense-table">
        <thead>
          <tr>
            <th>EXPENSE</th>
            <th>AMOUNT</th>
            <th>PAID BY</th>
            <th>SPLIT</th>
            <th>ACTION</th>
          </tr>
        </thead>

        <tbody>
          ${expenses.map((expense, index) => `
            <tr>
              <td>
                <strong>${escapeHtml(expense.description)}</strong>
              </td>

              <td>${money(expense.amount)}</td>

              <td>${escapeHtml(expense.paidBy)}</td>

              <td>
                ${expense.splitType === "custom" ? "Custom" : "Equal"}
              </td>

              <td>
                <button
                  class="remove-btn"
                  data-remove-expense="${index}"
                >
                  Remove
                </button>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;

  $("expenseList")
    .querySelectorAll("[data-remove-expense]")
    .forEach(button => {
      button.addEventListener("click", () => {
        expenses.splice(
          Number(button.dataset.removeExpense),
          1
        );

        renderExpenses();
        invalidateResult();
      });
    });
}

// =====================================
// DISTRIBUTE TAX AND TIP
// =====================================

function distributeExtra(
  extraCents,
  sharesCents,
  totalCents,
  names
) {
  const allocations = Object.fromEntries(
    names.map(name => [name, 0])
  );

  if (extraCents === 0 || totalCents <= 0) {
    return allocations;
  }

  const portions = names.map(name => {
    const exact =
      extraCents * sharesCents[name] / totalCents;

    const whole = Math.floor(exact);
    allocations[name] = whole;

    return {
      name,
      remainder: exact - whole
    };
  });

  let remaining = extraCents -
    Object.values(allocations).reduce(
      (a, b) => a + b,
      0
    );

  portions.sort(
    (a, b) => b.remainder - a.remainder
  );

  for (let i = 0; i < remaining; i++) {
    allocations[
      portions[i % portions.length].name
    ]++;
  }

  return allocations;
}

// =====================================
// CALCULATE EXPENSES
// =====================================

$("calculateBtn").addEventListener("click", () => {
  if (!members.length) {
    showMessage("Please add group members.");
    return;
  }

  if (!expenses.length) {
    showMessage("Please add at least one expense.");
    return;
  }

  const tax = Number($("taxAmount").value || 0);
  const tip = Number($("tipAmount").value || 0);

  if (
    !Number.isFinite(tax) ||
    !Number.isFinite(tip) ||
    tax < 0 ||
    tip < 0
  ) {
    showMessage("Tax and tip cannot be negative.");
    return;
  }

  const taxCents = toCents(tax);
  const tipCents = toCents(tip);
  const extraCents = taxCents + tipCents;
  const extraPaidBy = $("extraPaidBy").value;

  if (extraCents > 0 && !members.includes(extraPaidBy)) {
    showMessage("Please select who paid the tax or tip.");
    return;
  }

  const paidCents = Object.fromEntries(
    members.map(name => [name, 0])
  );

  const sharesCents = Object.fromEntries(
    members.map(name => [name, 0])
  );

  expenses.forEach(expense => {
    paidCents[expense.paidBy] += toCents(expense.amount);

    members.forEach(name => {
      sharesCents[name] += toCents(
        expense.shares[name] || 0
      );
    });
  });

  const expenseTotalCents = expenses.reduce(
    (sum, item) => sum + toCents(item.amount),
    0
  );

  if (expenseTotalCents <= 0) {
    showMessage("Expense total must be greater than zero.");
    return;
  }

  const taxShares = distributeExtra(
    taxCents,
    sharesCents,
    expenseTotalCents,
    members
  );

  const tipShares = distributeExtra(
    tipCents,
    sharesCents,
    expenseTotalCents,
    members
  );

  if (extraCents > 0) {
    paidCents[extraPaidBy] += extraCents;
  }

  const paid = {};
  const shares = {};
  const balances = {};

  members.forEach(name => {
    const finalShare =
      sharesCents[name] +
      taxShares[name] +
      tipShares[name];

    paid[name] = fromCents(paidCents[name]);
    shares[name] = fromCents(finalShare);

    balances[name] = fromCents(
      paidCents[name] - finalShare
    );
  });

  const totalCents = expenseTotalCents + extraCents;

  const result = {
    members: [...members],

    expenses: expenses.map(item => ({
      ...item,
      shares: { ...item.shares }
    })),

    paid,
    shares,
    balances,

    settlements: calculateSettlements(balances),

    expenseTotal: fromCents(expenseTotalCents),
    tax: fromCents(taxCents),
    tip: fromCents(tipCents),

    extraPaidBy: extraCents > 0 ? extraPaidBy : "",

    total: fromCents(totalCents)
  };

  latestResult = result;

  renderResult(result, true);

  saveHistoryRecord(result).catch(error => {
    console.error("History save failed:", error);

    showMessage(
      "Calculation completed, but cloud saving failed. Check your internet connection and Firestore rules."
    );
  });
});

// =====================================
// SETTLEMENT CALCULATION
// =====================================

function calculateSettlements(balances) {
  const creditors = [];
  const debtors = [];

  Object.entries(balances).forEach(
    ([name, balance]) => {
      const cents = toCents(balance);

      if (cents > 0) {
        creditors.push({
          name,
          amount: cents
        });

      } else if (cents < 0) {
        debtors.push({
          name,
          amount: -cents
        });
      }
    }
  );

  const settlements = [];

  let i = 0;
  let j = 0;

  while (
    i < debtors.length &&
    j < creditors.length
  ) {
    const amount = Math.min(
      debtors[i].amount,
      creditors[j].amount
    );

    if (amount > 0) {
      settlements.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amount: fromCents(amount)
      });
    }

    debtors[i].amount -= amount;
    creditors[j].amount -= amount;

    if (debtors[i].amount === 0) i++;
    if (creditors[j].amount === 0) j++;
  }

  return settlements;
}

// =====================================
// TRIP EXPENSE DASHBOARD
// =====================================

function renderResult(result, showActions = true) {
  const perPerson =
    result.total / result.members.length;

  const balanceRows = result.members.map(name => {
    const balance = result.balances[name];

    let balanceClass = "balance-zero";
    let balanceText = money(0);

    if (balance > 0.001) {
      balanceClass = "balance-positive";
      balanceText = "+" + money(balance);

    } else if (balance < -0.001) {
      balanceClass = "balance-negative";
      balanceText = "-" + money(Math.abs(balance));
    }

    return `
      <tr>
        <td><strong>${escapeHtml(name)}</strong></td>
        <td>${money(result.paid[name])}</td>
        <td>${money(result.shares[name])}</td>
        <td class="${balanceClass}">
          <strong>${balanceText}</strong>
        </td>
      </tr>
    `;
  }).join("");

  const settlementRows = result.settlements.length
    ? result.settlements.map(item => `
        <tr>
          <td>${escapeHtml(item.from)}</td>
          <td>${escapeHtml(item.to)}</td>
          <td><strong>${money(item.amount)}</strong></td>
        </tr>
      `).join("")

    : `
        <tr>
          <td colspan="3">Everyone is settled up!</td>
        </tr>
      `;

  $("resultArea").innerHTML = `
    <div
      class="result-card trip-dashboard"
      id="printableResult"
    >

      <h2 class="dashboard-title">
        TRIP EXPENSE DASHBOARD
      </h2>

      <div class="dashboard-cards">

        <div class="dashboard-stat">
          <span class="stat-label">TOTAL EXPENSES</span>
          <strong>${money(result.total)}</strong>
        </div>

        <div class="dashboard-stat">
          <span class="stat-label">PER PERSON SHARE</span>
          <strong>${money(perPerson)}</strong>
        </div>

      </div>

      <section class="dashboard-section">

        <h3>INDIVIDUAL BALANCE SUMMARY</h3>

        <div class="dashboard-table-wrapper">
          <table class="dashboard-table">

            <thead>
              <tr>
                <th>MEMBER</th>
                <th>PAID</th>
                <th>SHARE</th>
                <th>BALANCE</th>
              </tr>
            </thead>

            <tbody>
              ${balanceRows}
            </tbody>

          </table>
        </div>

      </section>

      <section class="dashboard-section">

        <h3>FINAL SETTLEMENT</h3>

        <div class="dashboard-table-wrapper">
          <table class="dashboard-table settlement-table">

            <thead>
              <tr>
                <th>FROM</th>
                <th>TO</th>
                <th>AMOUNT</th>
              </tr>
            </thead>

            <tbody>
              ${settlementRows}
            </tbody>

          </table>
        </div>

      </section>

      <div class="settled-message">
        ✓ All expenses settled
      </div>

      <p class="dashboard-note">
        Total includes expenses${result.tax > 0 ? ", tax" : ""}${result.tip > 0 ? " and tip" : ""}.
      </p>

    </div>

    ${showActions ? `
      <div class="action-buttons">
        <button id="copyResultBtn">Copy Summary</button>
        <button id="shareResultBtn">Share</button>
        <button id="printResultBtn">Print / PDF</button>
      </div>
    ` : ""}
  `;

  if (showActions) {
    $("copyResultBtn").addEventListener(
      "click",
      copyResult
    );

    $("shareResultBtn").addEventListener(
      "click",
      shareResult
    );

    $("printResultBtn").addEventListener(
      "click",
      () => window.print()
    );
  }
}

// =====================================
// RESULT TEXT
// =====================================

function resultAsText(result) {
  let text = "TRIP EXPENSE DASHBOARD\n\n";

  text += `Total Expenses: ${money(result.total)}\n`;

  text += `Per Person Share: ${money(
    result.total / result.members.length
  )}\n\n`;

  text += "INDIVIDUAL BALANCE SUMMARY\n";
  text += "MEMBER | PAID | SHARE | BALANCE\n";

  result.members.forEach(name => {
    text += `${name} | ${money(result.paid[name])} | ${money(result.shares[name])} | ${money(result.balances[name])}\n`;
  });

  text += "\nFINAL SETTLEMENT\n";
  text += "FROM | TO | AMOUNT\n";

  if (!result.settlements.length) {
    text += "Everyone is settled up!\n";

  } else {
    result.settlements.forEach(item => {
      text += `${item.from} | ${item.to} | ${money(item.amount)}\n`;
    });
  }

  return text;
}

// =====================================
// COPY RESULT
// =====================================

async function copyResult() {
  if (!latestResult) return;

  try {
    await navigator.clipboard.writeText(
      resultAsText(latestResult)
    );

    showMessage("Dashboard summary copied!");

  } catch {
    showMessage("Could not copy the summary.");
  }
}

// =====================================
// SHARE RESULT
// =====================================

async function shareResult() {
  if (!latestResult) return;

  const text = resultAsText(latestResult);

  if (navigator.share) {
    try {
      await navigator.share({
        title: "SplitEasy Trip Expense Dashboard",
        text
      });

    } catch (error) {
      if (error.name !== "AbortError") {
        showMessage("Unable to share the summary.");
      }
    }

  } else {
    try {
      await navigator.clipboard.writeText(text);

      showMessage(
        "Summary copied. You can paste it into WhatsApp."
      );

    } catch {
      showMessage("Unable to share or copy.");
    }
  }
}

// =====================================
// SAVE HISTORY
// =====================================

async function saveHistoryRecord(result) {
  const title = result.expenses
    .map(item => item.description)
    .slice(0, 2)
    .join(", ");

  await addDoc(historyCollection(), {
    title: title || "Expense calculation",
    total: result.total,
    result,
    createdAt: serverTimestamp()
  });

  await loadHistory();
}

// =====================================
// LOAD HISTORY
// =====================================

async function loadHistory() {
  if (!currentUser) return;

  $("historyStatus").textContent =
    "Loading your history...";

  try {
    const snapshot = await getDocs(
      historyCollection()
    );

    historyCache = snapshot.docs.map(document => ({
      id: document.id,
      ...document.data()
    }));

    historyCache.sort((a, b) => {
      const dateA = a.createdAt?.toMillis?.() || 0;
      const dateB = b.createdAt?.toMillis?.() || 0;

      return dateB - dateA;
    });

    $("historyStatus").textContent =
      `${historyCache.length} saved calculation(s)`;

    renderHistory();

  } catch (error) {
    console.error("History loading error:", error);

    $("historyStatus").textContent =
      "Could not load history. Check your internet connection and Firestore rules.";
  }
}

// =====================================
// DISPLAY HISTORY
// =====================================

function renderHistory() {
  const container = $("historyList");

  if (!historyCache.length) {
    container.innerHTML =
      '<p class="empty-state">No saved expense history yet.</p>';
    return;
  }

  container.innerHTML = historyCache.map(item => {
    const date = item.createdAt?.toDate
      ? item.createdAt.toDate().toLocaleString()
      : "Just saved";

    return `
      <div class="history-item">

        <div>
          <strong>
            ${escapeHtml(item.title || "Expense calculation")}
          </strong>

          <br>

          <small>
            ${escapeHtml(date)} · ${money(item.total)}
          </small>
        </div>

        <div class="action-buttons">

          <button data-view-history="${escapeHtml(item.id)}">
            View
          </button>

          <button
            class="delete-btn"
            data-delete-history="${escapeHtml(item.id)}"
          >
            Delete
          </button>

        </div>

      </div>
    `;
  }).join("");

  container
    .querySelectorAll("[data-view-history]")
    .forEach(button => {
      button.addEventListener("click", () => {
        const item = historyCache.find(
          record =>
            record.id === button.dataset.viewHistory
        );

        if (item?.result) {
          latestResult = item.result;

          renderResult(item.result, true);

          $("resultArea").scrollIntoView({
            behavior: "smooth"
          });
        }
      });
    });

  container
    .querySelectorAll("[data-delete-history]")
    .forEach(button => {
      button.addEventListener("click", async () => {
        const id = button.dataset.deleteHistory;

        if (!confirm("Delete this history record?")) {
          return;
        }

        try {
          await deleteDoc(
            doc(historyCollection(), id)
          );

          await loadHistory();

        } catch (error) {
          console.error(error);

          showMessage(
            "Could not delete this history record."
          );
        }
      });
    });
}

// =====================================
// CLEAR ALL HISTORY
// =====================================

$("clearHistoryBtn").addEventListener(
  "click",
  async () => {
    if (!currentUser) return;

    if (!historyCache.length) {
      showMessage("There is no history to delete.");
      return;
    }

    if (
      !confirm(
        "Are you sure you want to delete ALL your expense history?"
      )
    ) {
      return;
    }

    try {
      $("historyStatus").textContent =
        "Deleting history...";

      const snapshot = await getDocs(
        historyCollection()
      );

      for (const document of snapshot.docs) {
        await deleteDoc(document.ref);
      }

      await loadHistory();

      showMessage("All expense history deleted.");

    } catch (error) {
      console.error(error);

      showMessage(
        "Could not clear history. Please try again."
      );

      await loadHistory();
    }
  }
);

// =====================================
// START APPLICATION
// =====================================

initializeAuthentication().catch(error => {
  console.error("Firebase initialization error:", error);

  showAuthMessage(
    "Could not connect to Firebase. Check your configuration and internet connection."
  );
});

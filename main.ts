type Frequency = "monthly" | "weekly" | "yearly" | "custom";

type Category = {
  id: string;
  name: string;
  type?: string;
};

type Account = {
  id: string;
  name: string;
  type?: string;
  active: boolean;
};

type Bill = {
  id: string;
  name: string;
  amount: number;
  isVariable: boolean;
  frequency: Frequency;
  customDays?: number;
  nextDueDate: string; // ISO date
  lastPaidAt?: string;
};

type Expense = {
  id: string;
  date: string;
  amount: number;
  categoryId: string;
  accountId: string;
  billId?: string;
  description?: string;
};

type AppState = {
  categories: Category[];
  accounts: Account[];
  bills: Bill[];
  expenses: Expense[];
};

const STORAGE_KEY = "billing-app-state";

const todayISO = () => new Date().toISOString().slice(0, 10);

const formatCurrency = (value: number) =>
  value.toLocaleString("en-US", { style: "currency", currency: "USD" });

const formatDate = (value: string) =>
  new Date(value + "T00:00:00").toLocaleDateString();

const uid = () => Math.random().toString(36).slice(2, 9);

function loadState(): AppState {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    return JSON.parse(raw) as AppState;
  }

  const defaults: AppState = {
    categories: [
      { id: uid(), name: "Rent", type: "Expense" },
      { id: uid(), name: "Groceries", type: "Expense" },
      { id: uid(), name: "Utilities", type: "Expense" },
      { id: uid(), name: "Fun", type: "Expense" },
    ],
    accounts: [
      { id: uid(), name: "Checking", type: "Bank", active: true },
      { id: uid(), name: "Credit Card", type: "Card", active: true },
    ],
    bills: [
      {
        id: uid(),
        name: "Rent",
        amount: 1200,
        isVariable: false,
        frequency: "monthly",
        nextDueDate: todayISO().slice(0, 7) + "-01",
      },
      {
        id: uid(),
        name: "Electricity",
        amount: 80,
        isVariable: true,
        frequency: "monthly",
        nextDueDate: todayISO(),
      },
      {
        id: uid(),
        name: "Spotify",
        amount: 10.99,
        isVariable: false,
        frequency: "monthly",
        nextDueDate: todayISO(),
      },
    ],
    expenses: [],
  };

  saveState(defaults);
  return defaults;
}

function saveState(state: AppState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let state = loadState();

const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>(".tab"));
const panels = Array.from(document.querySelectorAll<HTMLElement>(".panel"));

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const target = tab.dataset.target;
    if (!target) return;
    tabs.forEach((t) => t.classList.toggle("active", t === tab));
    panels.forEach((p) => p.classList.toggle("active", p.id === target));
  });
});

const expenseDialog = document.querySelector<HTMLDialogElement>("#expense-dialog")!;
const expenseForm = document.querySelector<HTMLFormElement>("#expense-form")!;
const expensesTableBody = document.querySelector<HTMLTableSectionElement>("#expenses-table tbody")!;
const expenseFilters = document.querySelector<HTMLFormElement>("#expense-filters")!;
const resetExpenseFiltersBtn = document.querySelector<HTMLButtonElement>("#reset-expense-filters")!;

const billDialog = document.querySelector<HTMLDialogElement>("#bill-dialog")!;
const billForm = document.querySelector<HTMLFormElement>("#bill-form")!;
const billsTableBody = document.querySelector<HTMLTableSectionElement>("#bills-table tbody")!;

const accountDialog = document.querySelector<HTMLDialogElement>("#account-dialog")!;
const accountForm = document.querySelector<HTMLFormElement>("#account-form")!;
const accountsList = document.querySelector<HTMLUListElement>("#accounts-list")!;

const categoryDialog = document.querySelector<HTMLDialogElement>("#category-dialog")!;
const categoryForm = document.querySelector<HTMLFormElement>("#category-form")!;
const categoriesList = document.querySelector<HTMLUListElement>("#categories-list")!;

const dashboardSummary = document.querySelector<HTMLDivElement>("#dashboard-summary")!;
const dashboardUpcoming = document.querySelector<HTMLDivElement>("#dashboard-upcoming")!;
const dashboardCategoryBreakdown = document.querySelector<HTMLDivElement>("#dashboard-category-breakdown")!;
const topMetrics = document.querySelector<HTMLDivElement>("#top-metrics")!;

const newExpenseBtn = document.querySelector<HTMLButtonElement>("#new-expense-btn")!;
const newBillBtn = document.querySelector<HTMLButtonElement>("#new-bill-btn")!;
const newAccountBtn = document.querySelector<HTMLButtonElement>("#new-account-btn")!;
const newCategoryBtn = document.querySelector<HTMLButtonElement>("#new-category-btn")!;

const control = <T extends Element>(form: HTMLFormElement, name: string) =>
  form.elements.namedItem(name) as T;

function openDialog(dialog: HTMLDialogElement) {
  dialog.showModal();
}

function closeDialog(dialog: HTMLDialogElement) {
  dialog.close();
}

document.querySelectorAll<HTMLButtonElement>("[data-close]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const dialog = btn.closest("dialog") as HTMLDialogElement;
    dialog?.close();
  });
});

function renderSelectOptions(select: HTMLSelectElement, items: { id: string; name: string }[], includeEmpty = false) {
  select.innerHTML = "";
  if (includeEmpty) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "All";
    select.appendChild(opt);
  }
  items.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = item.id;
    opt.textContent = item.name;
    select.appendChild(opt);
  });
}

function getBillStatus(bill: Bill) {
  const today = new Date(todayISO());
  const due = new Date(bill.nextDueDate + "T00:00:00");
  const diffDays = Math.floor((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return { label: "Overdue", tone: "danger" };
  if (diffDays <= 7) return { label: "Due soon", tone: "warn" };
  return { label: "Upcoming", tone: "success" };
}

function advanceBillDueDate(bill: Bill, fromDate?: string) {
  const baseDate = fromDate ? new Date(fromDate + "T00:00:00") : new Date(bill.nextDueDate + "T00:00:00");
  let next = new Date(baseDate);
  const step = () => {
    if (bill.frequency === "monthly") next.setMonth(next.getMonth() + 1);
    if (bill.frequency === "weekly") next.setDate(next.getDate() + 7);
    if (bill.frequency === "yearly") next.setFullYear(next.getFullYear() + 1);
    if (bill.frequency === "custom") next.setDate(next.getDate() + (bill.customDays || 1));
  };
  step();
  const today = new Date(todayISO());
  while (next < today) {
    step();
  }
  bill.nextDueDate = next.toISOString().slice(0, 10);
  bill.lastPaidAt = fromDate;
}

function handleExpenseSave(event: SubmitEvent) {
  event.preventDefault();
  const data = new FormData(expenseForm);
  const payload: Expense = {
    id: (data.get("id") as string) || uid(),
    date: (data.get("date") as string) || todayISO(),
    amount: Number(data.get("amount")),
    categoryId: data.get("categoryId") as string,
    accountId: data.get("accountId") as string,
    billId: (data.get("billId") as string) || undefined,
    description: (data.get("description") as string) || "",
  };

  const existingIndex = state.expenses.findIndex((e) => e.id === payload.id);
  if (existingIndex >= 0) {
    state.expenses[existingIndex] = payload;
  } else {
    state.expenses.push(payload);
  }

  if (payload.billId) {
    const bill = state.bills.find((b) => b.id === payload.billId);
    if (bill) {
      advanceBillDueDate(bill, payload.date);
    }
  }

  saveState(state);
  closeDialog(expenseDialog);
  renderAll();
}

function handleBillSave(event: SubmitEvent) {
  event.preventDefault();
  const data = new FormData(billForm);
  const payload: Bill = {
    id: (data.get("id") as string) || uid(),
    name: (data.get("name") as string).trim(),
    amount: Number(data.get("amount")),
    isVariable: data.get("isVariable") === "on",
    frequency: data.get("frequency") as Frequency,
    customDays: data.get("customDays") ? Number(data.get("customDays")) : undefined,
    nextDueDate: data.get("nextDueDate") as string,
    lastPaidAt: state.bills.find((b) => b.id === data.get("id"))?.lastPaidAt,
  };

  const existingIndex = state.bills.findIndex((b) => b.id === payload.id);
  if (existingIndex >= 0) {
    state.bills[existingIndex] = payload;
  } else {
    state.bills.push(payload);
  }

  saveState(state);
  closeDialog(billDialog);
  renderAll();
}

function handleAccountSave(event: SubmitEvent) {
  event.preventDefault();
  const data = new FormData(accountForm);
  const payload: Account = {
    id: (data.get("id") as string) || uid(),
    name: (data.get("name") as string).trim(),
    type: (data.get("type") as string).trim(),
    active: data.get("active") === "on",
  };

  const existingIndex = state.accounts.findIndex((a) => a.id === payload.id);
  if (existingIndex >= 0) {
    state.accounts[existingIndex] = payload;
  } else {
    state.accounts.push(payload);
  }

  saveState(state);
  closeDialog(accountDialog);
  renderAll();
}

function handleCategorySave(event: SubmitEvent) {
  event.preventDefault();
  const data = new FormData(categoryForm);
  const payload: Category = {
    id: (data.get("id") as string) || uid(),
    name: (data.get("name") as string).trim(),
    type: (data.get("type") as string).trim(),
  };

  const existingIndex = state.categories.findIndex((c) => c.id === payload.id);
  if (existingIndex >= 0) {
    state.categories[existingIndex] = payload;
  } else {
    state.categories.push(payload);
  }

  saveState(state);
  closeDialog(categoryDialog);
  renderAll();
}

function renderExpensesTable() {
  const filters = new FormData(expenseFilters);
  const startDate = filters.get("startDate") as string | null;
  const endDate = filters.get("endDate") as string | null;
  const categoryId = filters.get("category") as string | null;
  const accountId = filters.get("account") as string | null;

  const filtered = state.expenses.filter((exp) => {
    if (startDate && exp.date < startDate) return false;
    if (endDate && exp.date > endDate) return false;
    if (categoryId && exp.categoryId !== categoryId) return false;
    if (accountId && exp.accountId !== accountId) return false;
    return true;
  });

  expensesTableBody.innerHTML = "";
  filtered
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach((exp) => {
      const row = document.createElement("tr");
      const category = state.categories.find((c) => c.id === exp.categoryId);
      const account = state.accounts.find((a) => a.id === exp.accountId);
      const bill = state.bills.find((b) => b.id === exp.billId);

      row.innerHTML = `
        <td>${formatDate(exp.date)}</td>
        <td>${category?.name || "—"}</td>
        <td>${account?.name || "—"}</td>
        <td>${exp.description || "—"}</td>
        <td>${formatCurrency(exp.amount)}</td>
        <td>${bill ? bill.name : "—"}</td>
        <td>
          <div class="table-actions">
            <button data-edit="${exp.id}">Edit</button>
            <button class="ghost" data-delete="${exp.id}">Delete</button>
          </div>
        </td>
      `;

      row.querySelector<HTMLButtonElement>('[data-edit]')?.addEventListener("click", () => {
        fillExpenseForm(exp);
        openDialog(expenseDialog);
      });
      row.querySelector<HTMLButtonElement>('[data-delete]')?.addEventListener("click", () => {
        state.expenses = state.expenses.filter((e) => e.id !== exp.id);
        saveState(state);
        renderAll();
      });

      expensesTableBody.appendChild(row);
    });
}

function renderBillsTable() {
  billsTableBody.innerHTML = "";
  const sorted = [...state.bills].sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  sorted.forEach((bill) => {
    const status = getBillStatus(bill);
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${bill.name}</td>
      <td>${bill.isVariable ? "Var." : formatCurrency(bill.amount)}</td>
      <td>${bill.frequency === "custom" ? `Every ${bill.customDays || 1}d` : bill.frequency}</td>
      <td>${formatDate(bill.nextDueDate)}</td>
      <td><span class="badge ${status.tone}">${status.label}</span></td>
      <td>
        <div class="table-actions">
          <button data-edit="${bill.id}">Edit</button>
          <button class="ghost" data-delete="${bill.id}">Delete</button>
        </div>
      </td>
    `;

    row.querySelector<HTMLButtonElement>('[data-edit]')?.addEventListener("click", () => {
      fillBillForm(bill);
      openDialog(billDialog);
    });
    row.querySelector<HTMLButtonElement>('[data-delete]')?.addEventListener("click", () => {
      state.bills = state.bills.filter((b) => b.id !== bill.id);
      saveState(state);
      renderAll();
    });
    billsTableBody.appendChild(row);
  });
}

function renderAccountsList() {
  accountsList.innerHTML = "";
  state.accounts.forEach((account) => {
    const item = document.createElement("li");
    item.className = "list-item";
    item.innerHTML = `
      <div>
        <strong>${account.name}</strong>
        <p class="muted">${account.type || "Account"}</p>
      </div>
      <div class="table-actions">
        <span class="badge ${account.active ? "success" : "warn"}">${account.active ? "Active" : "Inactive"}</span>
        <button data-edit="${account.id}">Edit</button>
        <button class="ghost" data-delete="${account.id}">Delete</button>
      </div>
    `;

    item.querySelector<HTMLButtonElement>('[data-edit]')?.addEventListener("click", () => {
      fillAccountForm(account);
      openDialog(accountDialog);
    });
    item.querySelector<HTMLButtonElement>('[data-delete]')?.addEventListener("click", () => {
      state.accounts = state.accounts.filter((a) => a.id !== account.id);
      saveState(state);
      renderAll();
    });
    accountsList.appendChild(item);
  });
}

function renderCategoriesList() {
  categoriesList.innerHTML = "";
  state.categories.forEach((category) => {
    const item = document.createElement("li");
    item.className = "list-item";
    item.innerHTML = `
      <div>
        <strong>${category.name}</strong>
        <p class="muted">${category.type || "Expense"}</p>
      </div>
      <div class="table-actions">
        <button data-edit="${category.id}">Edit</button>
        <button class="ghost" data-delete="${category.id}">Delete</button>
      </div>
    `;

    item.querySelector<HTMLButtonElement>('[data-edit]')?.addEventListener("click", () => {
      fillCategoryForm(category);
      openDialog(categoryDialog);
    });
    item.querySelector<HTMLButtonElement>('[data-delete]')?.addEventListener("click", () => {
      state.categories = state.categories.filter((c) => c.id !== category.id);
      saveState(state);
      renderAll();
    });

    categoriesList.appendChild(item);
  });
}

function fillExpenseForm(expense?: Expense) {
  expenseForm.reset();
  control<HTMLSelectElement>(expenseForm, "billId").value = "";
  if (!expense) return;
  control<HTMLInputElement>(expenseForm, "id").value = expense.id;
  control<HTMLInputElement>(expenseForm, "date").value = expense.date;
  control<HTMLInputElement>(expenseForm, "amount").value = expense.amount.toString();
  control<HTMLSelectElement>(expenseForm, "categoryId").value = expense.categoryId;
  control<HTMLSelectElement>(expenseForm, "accountId").value = expense.accountId;
  control<HTMLSelectElement>(expenseForm, "billId").value = expense.billId || "";
  control<HTMLTextAreaElement>(expenseForm, "description").value = expense.description || "";
}

function fillBillForm(bill?: Bill) {
  billForm.reset();
  billForm.querySelector(".custom-days")?.classList.add("hidden");
  if (!bill) return;
  control<HTMLInputElement>(billForm, "id").value = bill.id;
  control<HTMLInputElement>(billForm, "name").value = bill.name;
  control<HTMLInputElement>(billForm, "amount").value = bill.amount.toString();
  control<HTMLInputElement>(billForm, "isVariable").checked = bill.isVariable;
  control<HTMLSelectElement>(billForm, "frequency").value = bill.frequency;
  billForm.querySelector(".custom-days")?.classList.toggle("hidden", bill.frequency !== "custom");
  control<HTMLInputElement>(billForm, "customDays").value = bill.customDays?.toString() || "";
  control<HTMLInputElement>(billForm, "nextDueDate").value = bill.nextDueDate;
}

function fillAccountForm(account?: Account) {
  accountForm.reset();
  control<HTMLInputElement>(accountForm, "active").checked = true;
  if (!account) return;
  control<HTMLInputElement>(accountForm, "id").value = account.id;
  control<HTMLInputElement>(accountForm, "name").value = account.name;
  control<HTMLInputElement>(accountForm, "type").value = account.type || "";
  control<HTMLInputElement>(accountForm, "active").checked = account.active;
}

function fillCategoryForm(category?: Category) {
  categoryForm.reset();
  if (!category) return;
  control<HTMLInputElement>(categoryForm, "id").value = category.id;
  control<HTMLInputElement>(categoryForm, "name").value = category.name;
  control<HTMLInputElement>(categoryForm, "type").value = category.type || "";
}

function renderDashboard() {
  const thisMonth = new Date(todayISO());
  const startOfMonth = new Date(thisMonth.getFullYear(), thisMonth.getMonth(), 1).toISOString().slice(0, 10);
  const nextMonth = new Date(thisMonth.getFullYear(), thisMonth.getMonth() + 1, 1).toISOString().slice(0, 10);

  const monthlyExpenses = state.expenses.filter((exp) => exp.date >= startOfMonth && exp.date < nextMonth);
  const totalSpent = monthlyExpenses.reduce((sum, exp) => sum + exp.amount, 0);

  const perCategory = monthlyExpenses.reduce<Record<string, number>>((acc, exp) => {
    const category = state.categories.find((c) => c.id === exp.categoryId);
    if (!category) return acc;
    acc[category.name] = (acc[category.name] || 0) + exp.amount;
    return acc;
  }, {});

  const upcoming = [...state.bills]
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
    .slice(0, 5);

  const dueInDays = 14;
  const future = new Date(todayISO());
  future.setDate(future.getDate() + dueInDays);
  const dueSoonTotal = state.bills
    .filter((bill) => bill.nextDueDate <= future.toISOString().slice(0, 10))
    .reduce((sum, bill) => sum + bill.amount, 0);

  dashboardSummary.innerHTML = `
    <h2>Summary</h2>
    <div class="stat-grid">
      <div class="stat-card">
        <p class="muted">Spent this month</p>
        <strong>${formatCurrency(totalSpent)}</strong>
      </div>
      <div class="stat-card">
        <p class="muted">Expenses count</p>
        <strong>${monthlyExpenses.length}</strong>
      </div>
      <div class="stat-card">
        <p class="muted">Due next ${dueInDays} days</p>
        <strong>${formatCurrency(dueSoonTotal)}</strong>
      </div>
    </div>
  `;

  dashboardUpcoming.innerHTML = `
    <h2>Upcoming bills</h2>
    <ul class="list">
      ${upcoming
        .map((bill) => {
          const status = getBillStatus(bill);
          return `
            <li class="list-item">
              <div>
                <strong>${bill.name}</strong>
                <p class="muted">Due ${formatDate(bill.nextDueDate)}</p>
              </div>
              <div class="table-actions">
                <span class="badge ${status.tone}">${status.label}</span>
                <span>${bill.isVariable ? "Var." : formatCurrency(bill.amount)}</span>
              </div>
            </li>
          `;
        })
        .join("")}
    </ul>
  `;

  dashboardCategoryBreakdown.innerHTML = `
    <h2>Category breakdown (this month)</h2>
    <div class="stat-grid">
      ${Object.entries(perCategory)
        .map(
          ([name, total]) => `
          <div class="stat-card">
            <p class="muted">${name}</p>
            <strong>${formatCurrency(total)}</strong>
          </div>`
        )
        .join("") || "<p class='muted'>No expenses yet.</p>"}
    </div>
  `;

  topMetrics.innerHTML = `
    <div class="pill">
      <p class="muted">Spent this month</p>
      <strong>${formatCurrency(totalSpent)}</strong>
    </div>
    <div class="pill">
      <p class="muted">Bills due soon</p>
      <strong>${formatCurrency(dueSoonTotal)}</strong>
    </div>
    <div class="pill">
      <p class="muted">Upcoming bills</p>
      <strong>${state.bills.length}</strong>
    </div>
  `;
}

function populateFormOptions() {
  const expenseCategorySelect = expenseForm.elements.namedItem("categoryId") as HTMLSelectElement;
  const expenseAccountSelect = expenseForm.elements.namedItem("accountId") as HTMLSelectElement;
  const expenseBillSelect = expenseForm.elements.namedItem("billId") as HTMLSelectElement;

  renderSelectOptions(expenseCategorySelect, state.categories);
  renderSelectOptions(expenseAccountSelect, state.accounts);
  renderSelectOptions(expenseBillSelect, state.bills, true);

  renderSelectOptions(expenseFilters.elements.namedItem("category") as HTMLSelectElement, state.categories, true);
  renderSelectOptions(expenseFilters.elements.namedItem("account") as HTMLSelectElement, state.accounts, true);
}

function renderAll() {
  populateFormOptions();
  renderExpensesTable();
  renderBillsTable();
  renderAccountsList();
  renderCategoriesList();
  renderDashboard();
  saveState(state);
}

newExpenseBtn.addEventListener("click", () => {
  fillExpenseForm();
  openDialog(expenseDialog);
});
newBillBtn.addEventListener("click", () => {
  fillBillForm();
  openDialog(billDialog);
});
newAccountBtn.addEventListener("click", () => {
  fillAccountForm();
  openDialog(accountDialog);
});
newCategoryBtn.addEventListener("click", () => {
  fillCategoryForm();
  openDialog(categoryDialog);
});

expenseForm.addEventListener("submit", handleExpenseSave);
billForm.addEventListener("submit", handleBillSave);
accountForm.addEventListener("submit", handleAccountSave);
categoryForm.addEventListener("submit", handleCategorySave);

expenseFilters.addEventListener("submit", (event) => {
  event.preventDefault();
  renderExpensesTable();
});

resetExpenseFiltersBtn.addEventListener("click", () => {
  expenseFilters.reset();
  renderExpensesTable();
});

(billForm.elements.namedItem("frequency") as HTMLSelectElement).addEventListener("change", (event) => {
  const value = (event.target as HTMLSelectElement).value as Frequency;
  billForm.querySelector(".custom-days")?.classList.toggle("hidden", value !== "custom");
});

renderAll();

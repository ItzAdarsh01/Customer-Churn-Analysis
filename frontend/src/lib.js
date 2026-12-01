// Shared helpers: talking to the API, labels, rules and CSV files.

export async function api(path, body, signal) {
  const response = await fetch(`/api${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  const data = await response.json().catch(() => null);
  if (response.ok) return data;
  if (typeof data?.detail === "string") throw new Error(data.detail);
  if (Array.isArray(data?.detail)) {
    throw new Error(data.detail.map((e) => `${e.field}: ${e.message}`).join("; "));
  }
  throw new Error("The API did not answer. Is it running?");
}

export const NUMBER_FIELDS = ["tenure", "MonthlyCharges", "TotalCharges"];

const LABELS = {
  gender: "Gender", tenure: "Tenure (months)", MonthlyCharges: "Monthly charges",
  TotalCharges: "Total charges", StreamingTV: "Streaming TV",
};
export const label = (name) => LABELS[name] ?? name.replace(/([a-z])([A-Z])/g, "$1 $2");
export const showValue = (name, value) =>
  name === "SeniorCitizen" ? (Number(value) === 1 ? "Yes" : "No") : String(value);
export const percent = (p, digits = 1) => `${(p * 100).toFixed(digits)}%`;

// Display groups chosen for this website. The model's own yes/no line is 50%.
export function riskBand(p) {
  if (p >= 0.5) return { key: "high", text: "High risk" };
  if (p >= 0.3) return { key: "medium", text: "Medium risk" };
  return { key: "low", text: "Low risk" };
}

export const INTERNET_FIELDS = [
  "OnlineSecurity", "OnlineBackup", "DeviceProtection", "TechSupport",
  "StreamingTV", "StreamingMovies",
];

// Keep choices that depend on each other consistent.
export function applyRules(customer) {
  const next = { ...customer };
  for (const name of INTERNET_FIELDS) {
    if (next.InternetService === "No") next[name] = "No internet service";
    else if (next[name] === "No internet service") next[name] = "No";
  }
  if (next.PhoneService === "No") next.MultipleLines = "No phone service";
  else if (next.MultipleLines === "No phone service") next.MultipleLines = "No";
  return next;
}

const BASE = {
  gender: "Female", SeniorCitizen: 0, Partner: "No", Dependents: "No", tenure: 2,
  PhoneService: "Yes", MultipleLines: "No", InternetService: "DSL",
  OnlineSecurity: "No", OnlineBackup: "No", DeviceProtection: "No", TechSupport: "No",
  StreamingTV: "No", StreamingMovies: "No", Contract: "Month-to-month",
  PaperlessBilling: "Yes", PaymentMethod: "Mailed check",
  MonthlyCharges: 90, TotalCharges: 180,
};

// Made-up example customers
export const PRESETS = [
  { name: "New fiber user", icon: "⚡", values: { ...BASE, InternetService: "Fiber optic",
    StreamingTV: "Yes", StreamingMovies: "Yes", PaymentMethod: "Electronic check",
    MonthlyCharges: 95, TotalCharges: 190 } },
  { name: "Ravi (starter)", icon: "🙂", values: BASE },
  { name: "Loyal family", icon: "🏡", values: { ...BASE, Partner: "Yes", Dependents: "Yes",
    tenure: 60, Contract: "Two year", OnlineSecurity: "Yes", TechSupport: "Yes",
    PaymentMethod: "Credit card (automatic)", MonthlyCharges: 65, TotalCharges: 3900 } },
];

// ---------- CSV ----------

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const clean = text.replace(/^﻿/, "");
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (clean[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }

  const [header, ...lines] = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (!header) return { header: [], records: [] };
  const names = header.map((h) => h.trim());
  return {
    header: names,
    records: lines.map((line) =>
      Object.fromEntries(names.map((name, i) => [name, (line[i] ?? "").trim()]))),
  };
}

// CSV text -> the types that the API expects
export function toCustomer(record) {
  const { customerID, Churn, ...customer } = record;
  for (const name of [...NUMBER_FIELDS, "SeniorCitizen"]) {
    if (name in customer && customer[name] !== "" && Number.isFinite(Number(customer[name]))) {
      customer[name] = Number(customer[name]);
    }
  }
  // Same rule as in training: a blank total is 0 only for a brand-new customer
  if (customer.TotalCharges === "" && customer.tenure === 0) customer.TotalCharges = 0;
  return customer;
}

export function downloadCsv(filename, rows) {
  const escape = (value) => {
    let text = String(value ?? "");
    // Stop spreadsheet programs from running a cell as a formula
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const header = Object.keys(rows[0]);
  const body = [header, ...rows.map((r) => header.map((h) => r[h]))]
    .map((line) => line.map(escape).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: filename });
  link.click();
  URL.revokeObjectURL(url);
}

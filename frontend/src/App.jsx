// The app shell: navigation, theme and the three pages.
import { useEffect, useState } from "react";
import Batch from "./components/Batch.jsx";
import Insights from "./components/Insights.jsx";
import Predict from "./components/Predict.jsx";
import { PRESETS, api } from "./lib.js";

const PAGES = [
  { key: "predict", icon: "🎯", name: "Predict", title: "Live churn predictor",
    text: "Change any detail and the estimate updates by itself." },
  { key: "batch", icon: "📂", name: "Batch", title: "Batch scoring",
    text: "Upload a CSV file and find the customers with the highest estimates." },
  { key: "insights", icon: "📊", name: "Insights", title: "Data & model insights",
    text: "Patterns in the data, model results and a decision simulator." },
];

const startTheme = () => localStorage.getItem("churn-theme")
  ?? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");

export default function App() {
  const [page, setPage] = useState("predict");
  const [theme, setTheme] = useState(startTheme);
  const [options, setOptions] = useState(null);
  const [error, setError] = useState("");
  const [customer, setCustomer] = useState(PRESETS[0].values);
  const [batchRows, setBatchRows] = useState([]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("churn-theme", theme);
  }, [theme]);

  const connect = () => {
    setError("");
    api("/options").then(setOptions)
      .catch(() => setError("Cannot reach the API. Start FastAPI, then press Retry."));
  };
  useEffect(connect, []);

  function openCustomer(selected) {
    setCustomer(selected);
    setPage("predict");
    window.scrollTo(0, 0);
  }

  const info = PAGES.find((p) => p.key === page);

  return (
    <div className="shell">
      <nav className="sidebar">
        <div className="brand"><span className="logo">◎</span><div><b>ChurnScope</b>
          <small>Retention intelligence</small></div></div>
        {PAGES.map((p) => (
          <button key={p.key} aria-current={page === p.key ? "page" : undefined}
            onClick={() => setPage(p.key)}>
            <span>{p.icon}</span> {p.name}
          </button>
        ))}
        <div className="spacer" />
        <p className="status">
          <i className={options ? "dot ok" : "dot off"} />
          {options ? "Model loaded" : "API not connected"}
        </p>
        <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? "☀️ Light mode" : "🌙 Dark mode"}
        </button>
      </nav>

      <main>
        <header>
          <h1>{info.title}</h1>
          <p className="muted">{info.text}</p>
        </header>
        {error && !options && (
          <p className="error" role="alert">{error} <button className="chip" onClick={connect}>Retry</button></p>
        )}
        {!options && !error && <p className="muted">Connecting…</p>}
        {options && page === "predict" && (
          <Predict options={options} customer={customer} setCustomer={setCustomer} />
        )}
        {options && page === "batch" && (
          <Batch rows={batchRows} setRows={setBatchRows} openCustomer={openCustomer} />
        )}
        {options && page === "insights" && <Insights />}
      </main>
    </div>
  );
}

// The live predictor page.
import { useEffect, useState } from "react";
import { Gauge, Reasons, TenureChart } from "./Charts.jsx";
import {
  INTERNET_FIELDS, PRESETS, api, applyRules, label, percent, showValue,
} from "../lib.js";

const SECTIONS = [
  { title: "👤 Profile", fields: ["gender", "SeniorCitizen", "Partner", "Dependents"] },
  { title: "📡 Services", fields: ["PhoneService", "MultipleLines", "InternetService", ...INTERNET_FIELDS] },
  { title: "💳 Contract & payment", fields: ["Contract", "PaperlessBilling", "PaymentMethod"] },
];

// A row of buttons for short lists, a dropdown for long ones
function Choice({ name, values, value, onChange }) {
  const locked = String(value).startsWith("No internet") || value === "No phone service";
  const shown = values.filter((v) => !String(v).startsWith("No internet") && v !== "No phone service");
  if (locked) {
    return (
      <div className="field">
        <span>{label(name)}</span>
        <em className="locked">🔒 {value}</em>
      </div>
    );
  }
  if (shown.length > 3) {
    return (
      <label className="field">
        <span>{label(name)}</span>
        <select value={String(value)}
          onChange={(e) => onChange(shown.find((v) => String(v) === e.target.value))}>
          {shown.map((v) => <option key={v} value={String(v)}>{showValue(name, v)}</option>)}
        </select>
      </label>
    );
  }
  return (
    <div className="field">
      <span id={`label-${name}`}>{label(name)}</span>
      <div className="segmented" role="group" aria-labelledby={`label-${name}`}>
        {shown.map((v) => (
          <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>
            {showValue(name, v)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Slider({ title, value, min, max, step, onChange }) {
  const set = (text) => onChange(text === "" ? "" : Number(text));
  return (
    <div className="slider">
      <label>
        <span>{title}</span>
        <input type="number" min={min} step={step} value={value} aria-label={title}
          onChange={(e) => set(e.target.value)} />
      </label>
      <input type="range" min={min} max={max} step={step} value={value === "" ? min : value}
        aria-label={`${title} slider`} onChange={(e) => set(e.target.value)} />
    </div>
  );
}

const SAVED_KEY = "churn-scenarios";
function readSaved() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVED_KEY));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export default function Predict({ options, customer, setCustomer }) {
  const [autoTotal, setAutoTotal] = useState(
    () => customer.TotalCharges === customer.tenure * customer.MonthlyCharges);
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [saved, setSaved] = useState(readSaved);

  useEffect(() => localStorage.setItem(SAVED_KEY, JSON.stringify(saved)), [saved]);

  // Predict again shortly after the last change
  useEffect(() => {
    const incomplete = [customer.tenure, customer.MonthlyCharges, customer.TotalCharges].includes("");
    if (incomplete) {
      setAnalysis(null);
      setError("Fill in tenure and both charges.");
      setBusy(false);
      return;
    }
    const controller = new AbortController();
    setBusy(true);
    const timer = setTimeout(() => {
      api("/analyze", customer, controller.signal)
        .then((data) => { setAnalysis(data); setError(""); setBusy(false); })
        .catch((e) => {
          if (e.name === "AbortError") return;
          setAnalysis(null); setError(e.message); setBusy(false);
        });
    }, 300);
    // A newer change cancels the older request
    return () => { clearTimeout(timer); controller.abort(); };
  }, [customer]);

  function update(changes, auto = autoTotal) {
    let next = applyRules({ ...customer, ...changes });
    if (auto && next.tenure !== "" && next.MonthlyCharges !== "") {
      next.TotalCharges = Math.round(next.tenure * next.MonthlyCharges * 100) / 100;
    }
    setCustomer(next);
  }

  const save = () => setSaved([
    { id: Date.now(), name: `Scenario ${saved.length + 1}`, customer,
      probability: analysis.churn_probability },
    ...saved,
  ].slice(0, 6));

  return (
    <>
      <div className="presets">
        <span>Try an example:</span>
        {PRESETS.map((p) => (
          <button key={p.name} className="chip" onClick={() => {
            setAutoTotal(p.values.TotalCharges === p.values.tenure * p.values.MonthlyCharges);
            setCustomer(p.values);
          }}>
            {p.icon} {p.name}
          </button>
        ))}
      </div>

      <div className="layout">
        <div className="stack">
          <section className="card">
            <h2>📅 Usage & billing</h2>
            <Slider title="Tenure (months)" value={customer.tenure} min={0} max={72} step={1}
              onChange={(v) => update({ tenure: v === "" ? "" : Math.round(v) })} />
            <Slider title="Monthly charges" value={customer.MonthlyCharges} min={0} max={130} step={0.05}
              onChange={(v) => update({ MonthlyCharges: v })} />
            <label className="check">
              <input type="checkbox" checked={autoTotal}
                onChange={(e) => { setAutoTotal(e.target.checked); update({}, e.target.checked); }} />
              Estimate total charges (tenure × monthly)
            </label>
            {!autoTotal && (
              <Slider title="Total charges" value={customer.TotalCharges} min={0} max={9000} step={0.05}
                onChange={(v) => update({ TotalCharges: v }, false)} />
            )}
            {autoTotal && <p className="muted">Total charges: <b>{customer.TotalCharges}</b></p>}
          </section>

          {SECTIONS.map((s) => (
            <section className="card" key={s.title}>
              <h2>{s.title}</h2>
              <div className="fields">
                {s.fields.map((name) => (
                  <Choice key={name} name={name} values={options[name]} value={customer[name]}
                    onChange={(v) => update({ [name]: v })} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="stack sticky">
          <section className={`card center ${busy ? "busy" : ""}`} aria-live="polite">
            {error && <p className="error" role="alert">{error}</p>}
            {!error && !analysis && <p className="muted">Calculating…</p>}
            {analysis && (
              <>
                <Gauge value={analysis.churn_probability} />
                <p>
                  Model's answer: <b>{analysis.will_churn ? "likely to leave" : "likely to stay"}</b>
                  <br /><small className="muted">50% decision line · an estimate, not a certainty</small>
                </p>
                <button className="primary" onClick={save} disabled={busy}>＋ Save scenario</button>
              </>
            )}
          </section>

          {analysis && (
            <section className={`card ${busy ? "busy" : ""}`}>
              <h2>🔍 Why this score?</h2>
              <p className="muted">Top fields, compared with the average training customer.</p>
              <Reasons reasons={analysis.reasons} />
              <p className="note">
                This shows how the model calculates, not what causes churn. Tenure and charges are
                closely linked, so read their separate bars with care.
              </p>
            </section>
          )}
        </aside>
      </div>

      {analysis && (
        <div className={`stack ${busy ? "busy" : ""}`}>
          <section className="card">
            <h2>💡 What-if explorer</h2>
            <p className="muted">One change at a time. Charges and everything else stay the same.</p>
            {analysis.what_if.length === 0 && <p>No single change tried here lowers the estimate.</p>}
            <div className="ideas">
              {analysis.what_if.slice(0, 6).map((idea) => (
                <article key={idea.feature} className="idea">
                  <h3>{label(idea.feature)}</h3>
                  <p>{idea.from} → <b>{idea.to}</b></p>
                  <p className="big">{percent(idea.probability)}</p>
                  <p className="good">▼ {(-idea.change * 100).toFixed(1)} points</p>
                  <button className="chip" onClick={() => update({ [idea.feature]: idea.to })}>
                    Try it
                  </button>
                </article>
              ))}
            </div>
            <p className="note">
              These are changes in the model's estimate. They do not prove that making the change
              would keep a real customer.
            </p>
          </section>

          <section className="card">
            <h2>📈 Risk over time, by contract</h2>
            <p className="muted">
              Same customer at each tenure, assuming total = tenure × monthly. Hover to read values.
            </p>
            <TenureChart curves={analysis.tenure_curves} tenure={Number(customer.tenure) || 0}
              contract={customer.Contract} />
          </section>
        </div>
      )}

      {saved.length > 0 && (
        <section className="card">
          <h2>🗂️ Saved scenarios</h2>
          <p className="muted">Stored in this browser. Keeps the latest 6.</p>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Name</th><th>Contract</th><th>Internet</th><th>Tenure</th>
                <th>Monthly</th><th>Chance</th><th /></tr></thead>
              <tbody>
                {saved.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <input className="name" value={s.name} aria-label="Scenario name"
                        onChange={(e) => setSaved(saved.map((x) =>
                          x.id === s.id ? { ...x, name: e.target.value } : x))} />
                    </td>
                    <td>{s.customer.Contract}</td>
                    <td>{s.customer.InternetService}</td>
                    <td>{s.customer.tenure}</td>
                    <td>{s.customer.MonthlyCharges}</td>
                    <td><b>{percent(s.probability)}</b></td>
                    <td className="actions">
                      <button className="chip" onClick={() => { setAutoTotal(false); setCustomer(s.customer); }}>Load</button>
                      <button className="chip" onClick={() => setSaved(saved.filter((x) => x.id !== s.id))}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

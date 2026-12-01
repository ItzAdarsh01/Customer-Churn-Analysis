// Data charts, model comparison and the threshold / profit calculator.
import { useEffect, useState } from "react";
import { BarList } from "./Charts.jsx";
import { api, percent } from "../lib.js";

const rates = (list) => list.map((g) => ({
  name: g.group, value: g.rate, text: percent(g.rate),
  title: `${g.customers} customers`,
}));

function NumberBox({ title, value, onChange, max }) {
  return (
    <label className="field">
      <span>{title}</span>
      <input type="number" min="0" max={max} value={value}
        onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export default function Insights() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [metric, setMetric] = useState("accuracy");
  const [step, setStep] = useState(9); // position of the 50% threshold
  const [loss, setLoss] = useState("5000");
  const [offer, setOffer] = useState("200");
  const [success, setSuccess] = useState("30");

  useEffect(() => { api("/report").then(setReport).catch((e) => setError(e.message)); }, []);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!report) return <p className="muted">Loading insights…</p>;

  const { data, models, thresholds, final_test: final } = report;
  const clamp = (text, max = Infinity) => Math.min(max, Math.max(0, Number(text) || 0));
  // Extra money compared with making no offers at all
  const value = (t) => t.tp * (clamp(success, 100) / 100) * clamp(loss) - (t.tp + t.fp) * clamp(offer);
  const best = thresholds.reduce((a, b) => (value(b) > value(a) ? b : a));
  const now = thresholds[step];
  const money = (n) => Math.round(n).toLocaleString("en-IN");

  const metricNames = { accuracy: "Accuracy", recall: "Recall", precision: "Precision", f1: "F1", roc_auc: "ROC-AUC" };
  const show = (m) => (metric === "roc_auc" ? m.roc_auc.toFixed(3) : percent(m[metric]));

  return (
    <div className="stack">
      <div className="tiles">
        <div className="tile"><span>Customers in dataset</span><b>{data.customers.toLocaleString()}</b>
          <small>IBM Telco</small></div>
        <div className="tile"><span>Churn rate</span><b>{percent(data.churn_rate)}</b>
          <small>whole dataset</small></div>
        <div className="tile"><span>Final test accuracy</span><b>{percent(final.accuracy)}</b>
          <small>{report.test_customers.toLocaleString()} test customers</small></div>
        <div className="tile"><span>Final test recall</span><b>{percent(final.recall)}</b>
          <small>{final.tp} of {final.tp + final.fn} churners found</small></div>
      </div>

      <div className="grid2">
        {[["by_contract", "Churn by contract"], ["by_tenure", "Churn by tenure (months)"],
          ["by_internet", "Churn by internet service"], ["by_payment", "Churn by payment method"]]
          .map(([key, title]) => (
            <section className="card" key={key}>
              <h2>{title}</h2>
              <BarList items={rates(data[key])} max={0.6} />
            </section>
          ))}
      </div>
      <p className="note">Patterns in past data. They do not show what causes churn.</p>

      <section className="card">
        <div className="toolbar">
          <h2>🏁 Model comparison</h2>
          <div className="segmented" role="group" aria-label="Metric">
            {Object.entries(metricNames).map(([key, text]) => (
              <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{text}</button>
            ))}
          </div>
        </div>
        <p className="muted">
          Cross-validation on {report.training_customers.toLocaleString()} training customers, 50% line.
          The website uses <b>{report.chosen_model}</b>.
        </p>
        <BarList max={1} items={[...models].sort((a, b) => b[metric] - a[metric])
          .map((m) => ({ name: m.name, value: m[metric], text: show(m) }))} />
        <p className="note">
          Small gaps are not reliable wins. The neural network is one run; its results change with the random seed.
          Settings were not tuned equally for every model.
        </p>
      </section>

      <section className="card">
        <h2>🎚️ Threshold & profit simulator</h2>
        <p className="muted">
          {report.chosen_model}, cross-validation on training data. Changing this does <b>not</b> change
          the 50% line used on the other pages.
        </p>
        <div className="fields">
          <NumberBox title="Loss when a customer leaves (₹)" value={loss} onChange={setLoss} />
          <NumberBox title="Cost of one offer (₹)" value={offer} onChange={setOffer} />
          <NumberBox title="Churners the offer saves (%)" value={success} onChange={setSuccess} max="100" />
        </div>
        <label className="slider">
          <span>Contact customers with a chance of at least <b>{percent(now.threshold, 0)}</b></span>
          <input type="range" min="0" max={thresholds.length - 1} value={step}
            onChange={(e) => setStep(Number(e.target.value))} />
        </label>
        <div className="tiles">
          <div className="tile"><span>Churners found</span><b>{percent(now.recall)}</b>
            <small>{now.tp} found, {now.fn} missed</small></div>
          <div className="tile"><span>Precision</span><b>{percent(now.precision)}</b>
            <small>{now.fp} false alarms</small></div>
          <div className="tile"><span>Estimated net value</span><b>₹{money(value(now))}</b>
            <small>compared with no offers</small></div>
          <div className="tile"><span>Best of tested lines</span><b>{percent(best.threshold, 0)}</b>
            <small>₹{money(value(best))}</small></div>
        </div>
        <div className="confusion">
          <span /><b>Predicted stay</b><b>Predicted leave</b>
          <b>Actually stayed</b><div>{now.tn}<small>correct</small></div><div>{now.fp}<small>false alarm</small></div>
          <b>Actually left</b><div>{now.fn}<small>missed</small></div><div>{now.tp}<small>found</small></div>
        </div>
        <p className="note">
          The money figures are only as good as the three numbers you type. The defaults are made up.
          It assumes offers go only to customers above the line, and saves are the same share for all churners.
        </p>
      </section>
    </div>
  );
}

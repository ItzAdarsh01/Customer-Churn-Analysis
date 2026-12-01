// Score many customers from a CSV file.
import { useState } from "react";
import { BarList } from "./Charts.jsx";
import { api, downloadCsv, parseCsv, percent, riskBand, toCustomer } from "../lib.js";

const PAGE_SIZE = 15;

export default function Batch({ rows, setRows, openCustomer }) {
  // rows live in App, so they stay when you switch pages
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [descending, setDescending] = useState(true);
  const [page, setPage] = useState(0);
  const [dragging, setDragging] = useState(false);

  async function score(records) {
    if (records.length === 0) throw new Error("The file has no customer rows.");
    if (records.length > 10000) throw new Error("Please use at most 10,000 rows.");
    const customers = records.map(toCustomer);
    const data = await api("/batch", { customers });
    setRows(data.results.map((result, i) => ({
      id: records[i].customerID || `Row ${i + 1}`,
      customer: customers[i],
      probability: result.churn_probability,
      error: result.error,
    })));
    setPage(0); setFilter("all"); setSearch("");
  }

  async function run(job) {
    setBusy(true); setError("");
    try { await job(); }
    catch (e) { setError(e.message); setRows([]); }
    finally { setBusy(false); }
  }

  const useFile = (file) => file && run(async () => {
    if (file.size > 5_000_000) throw new Error("Please use a file smaller than 5 MB.");
    await score(parseCsv(await file.text()).records);
  });
  const useSample = () => run(async () => score(await api("/sample")));
  const template = () => run(async () => {
    const [first] = await api("/sample");
    downloadCsv("churn_template.csv", [{ customerID: "EXAMPLE-1", ...first }]);
  });

  const scored = rows.filter((r) => r.probability !== null);
  const failed = rows.length - scored.length;
  const high = scored.filter((r) => r.probability >= 0.5);
  const average = scored.reduce((sum, r) => sum + r.probability, 0) / (scored.length || 1);
  const atRisk = high.reduce((sum, r) => sum + r.customer.MonthlyCharges, 0);

  const visible = rows
    .filter((r) => filter === "all"
      || (filter === "error" ? r.error : r.probability !== null && riskBand(r.probability).key === filter))
    .filter((r) => r.id.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (descending ? -1 : 1) * ((a.probability ?? -1) - (b.probability ?? -1)));
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);

  const buckets = [0, 1, 2, 3, 4].map((i) => {
    const count = scored.filter((r) => Math.min(4, Math.floor(r.probability * 5)) === i).length;
    return { name: `${i * 20}–${(i + 1) * 20}%`, value: count, text: String(count) };
  });

  const exportRows = () => downloadCsv("churn_predictions.csv", visible.map((r) => ({
    customerID: r.id,
    churn_probability: r.probability === null ? "" : r.probability.toFixed(4),
    risk: r.probability === null ? "" : riskBand(r.probability).text,
    error: r.error ?? "",
  })));

  return (
    <div className="stack">
      <section className={`card drop ${dragging ? "over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); useFile(e.dataTransfer.files[0]); }}>
        <h2>📂 Score many customers at once</h2>
        <p className="muted">Drop a CSV file here. It needs the 19 customer columns; customerID is optional.</p>
        <div className="buttons">
          <label className="primary file">
            Choose CSV
            <input type="file" accept=".csv,text/csv" disabled={busy}
              onChange={(e) => { useFile(e.target.files[0]); e.target.value = ""; }} />
          </label>
          <button className="chip" onClick={useSample} disabled={busy}>▶ Load 100 sample customers</button>
          <button className="chip" onClick={template} disabled={busy}>⬇ Download template</button>
        </div>
        {busy && <p className="muted">Scoring…</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {rows.length > 0 && (
        <>
          <div className="tiles">
            <div className="tile"><span>Customers scored</span><b>{scored.length}</b>
              <small>{failed} rows with errors</small></div>
            <div className="tile"><span>High risk (≥ 50%)</span><b>{high.length}</b>
              <small>{percent(high.length / (scored.length || 1))} of scored</small></div>
            <div className="tile"><span>Average chance</span><b>{percent(average)}</b>
              <small>across scored rows</small></div>
            <div className="tile"><span>Monthly charges, high risk</span>
              <b>{Math.round(atRisk).toLocaleString()}</b><small>not a predicted loss</small></div>
          </div>

          <section className="card">
            <h2>Spread of churn chances</h2>
            <p className="muted">Number of customers in each range.</p>
            <BarList items={buckets} />
          </section>

          <section className="card">
            <div className="toolbar">
              <input type="search" placeholder="Search customer ID" value={search}
                aria-label="Search customer ID"
                onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
              <select value={filter} aria-label="Filter by risk"
                onChange={(e) => { setFilter(e.target.value); setPage(0); }}>
                <option value="all">All rows</option>
                <option value="high">High (50% or more)</option>
                <option value="medium">Medium (30–50%)</option>
                <option value="low">Low (below 30%)</option>
                <option value="error">Errors</option>
              </select>
              <button className="chip" onClick={() => setDescending(!descending)}>
                Sort: {descending ? "highest first ↓" : "lowest first ↑"}
              </button>
              <button className="chip" onClick={exportRows} disabled={!visible.length}>⬇ Export view</button>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Customer</th><th>Contract</th><th>Tenure</th><th>Monthly</th>
                  <th>Chance</th><th>Risk</th><th /></tr></thead>
                <tbody>
                  {visible.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((r, i) => (
                    <tr key={`${r.id}-${i}`}>
                      <td>{r.id}</td>
                      {r.error ? <td colSpan="6" className="bad">{r.error}</td> : (
                        <>
                          <td>{r.customer.Contract}</td>
                          <td>{r.customer.tenure}</td>
                          <td>{r.customer.MonthlyCharges}</td>
                          <td><b>{percent(r.probability)}</b></td>
                          <td><span className={`badge ${riskBand(r.probability).key}`}>
                            {riskBand(r.probability).text}</span></td>
                          <td><button className="chip" onClick={() => openCustomer(r.customer)}>Analyze →</button></td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <button className="chip" disabled={current === 0} onClick={() => setPage(current - 1)}>← Prev</button>
              <span>Page {current + 1} of {pages} · {visible.length} rows</span>
              <button className="chip" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next →</button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

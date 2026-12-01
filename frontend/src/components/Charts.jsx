// Small charts drawn with SVG and HTML, without a chart library.
import { useState } from "react";
import { label, percent, riskBand, showValue } from "../lib.js";

// Half-circle meter for one probability
export function Gauge({ value }) {
  const band = riskBand(value);
  const arc = "M 20 110 A 90 90 0 0 1 200 110";
  return (
    <div className="gauge">
      <svg viewBox="0 0 220 125" role="img" aria-label={`Churn chance ${percent(value)}`}>
        <path d={arc} className="gauge-track" pathLength="100" />
        <path d={arc} className={`gauge-fill ${band.key}`} pathLength="100"
          style={{ strokeDasharray: `${value * 100} 100` }} />
        <text x="110" y="96" textAnchor="middle" className="gauge-number">{percent(value)}</text>
        <text x="110" y="116" textAnchor="middle" className="gauge-caption">churn chance</text>
      </svg>
      <span className={`badge ${band.key}`}>
        {band.key === "high" ? "▲" : band.key === "medium" ? "◆" : "●"} {band.text}
      </span>
    </div>
  );
}

// Bars going right (raises the score) or left (lowers it) from a centre line
export function Reasons({ reasons }) {
  const top = reasons.slice(0, 8);
  const max = Math.max(...top.map((r) => Math.abs(r.impact)), 0.001);
  return (
    <>
      <div className="legend">
        <span><i className="dot blue" /> lowers risk</span>
        <span><i className="dot orange" /> raises risk</span>
      </div>
      <ul className="reasons">
        {top.map((r) => {
          const up = r.impact > 0;
          return (
            <li key={r.feature} title={`Effect on the model's score: ${up ? "+" : ""}${r.impact.toFixed(2)}`}>
              <span>{label(r.feature)}: <b>{showValue(r.feature, r.value)}</b></span>
              <span className="axis">
                <span className={up ? "bar up" : "bar down"}
                  style={{ width: `${(Math.abs(r.impact) / max) * 50}%` }} />
              </span>
              <small>{up ? "+" : "−"}{Math.abs(r.impact).toFixed(2)}</small>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const SERIES = ["s1", "s2", "s3"];

// One line per contract type: churn chance for each tenure
export function TenureChart({ curves, tenure, contract }) {
  const [hover, setHover] = useState(null);
  const names = Object.keys(curves);
  const W = 720, H = 280, L = 44, R = 14, T = 12, B = 36;
  const x = (m) => L + (m / 72) * (W - L - R);
  const y = (p) => T + (1 - p) * (H - T - B);
  const month = hover ?? Math.min(tenure, 72);

  function move(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const at = ((event.clientX - box.left) / box.width) * W;
    setHover(Math.max(0, Math.min(72, Math.round(((at - L) / (W - L - R)) * 72))));
  }

  return (
    <>
      <div className="legend">
        {names.map((n, i) => <span key={n}><i className={`dot ${SERIES[i]}`} /> {n}</span>)}
      </div>
      <div className="table-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" onMouseMove={move}
        onMouseLeave={() => setHover(null)} role="img"
        aria-label="Estimated churn chance by tenure for each contract type">
        {[0, 0.25, 0.5, 0.75, 1].map((p) => (
          <g key={p}>
            <line x1={L} x2={W - R} y1={y(p)} y2={y(p)} className="grid" />
            <text x={L - 8} y={y(p) + 4} textAnchor="end">{p * 100}%</text>
          </g>
        ))}
        {[0, 12, 24, 36, 48, 60, 72].map((m) => (
          <text key={m} x={x(m)} y={H - 18} textAnchor="middle">{m}</text>
        ))}
        <text x={(L + W - R) / 2} y={H - 2} textAnchor="middle">Months with the company</text>
        <line x1={x(month)} x2={x(month)} y1={T} y2={H - B} className="crosshair" />
        {names.map((n, i) => (
          <polyline key={n} className={`line ${SERIES[i]}`}
            points={curves[n].map((p, m) => `${x(m)},${y(p)}`).join(" ")} />
        ))}
        {names.map((n, i) => (
          <circle key={n} className={`point ${SERIES[i]}`} cx={x(month)} cy={y(curves[n][month])}
            r={n === contract ? 6 : 4} />
        ))}
      </svg>
      </div>
      <p className="readout">
        <b>Month {month}:</b> {names.map((n) => `${n} ${percent(curves[n][month])}`).join(" · ")}
      </p>
    </>
  );
}

// Horizontal bars with the value written next to each one
export function BarList({ items, max }) {
  const top = max ?? Math.max(...items.map((i) => i.value), 0.0001);
  return (
    <ul className="barlist">
      {items.map((i) => (
        <li key={i.name} title={i.title}>
          <span>{i.name}</span>
          <span className="track">
            <span style={{ width: `${(i.value / top) * 100}%` }} />
          </span>
          <b>{i.text}</b>
        </li>
      ))}
    </ul>
  );
}

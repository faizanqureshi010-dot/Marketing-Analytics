import { useState, useCallback, useMemo } from "react";
import Papa from "papaparse";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell
} from "recharts";

// ── Design tokens ──────────────────────────────────────────────
const C = {
  bg:       "#0D0F14",
  surface:  "#141720",
  border:   "#1E2330",
  accent:   "#4F6EF7",
  accentLo: "#4F6EF720",
  green:    "#22C97A",
  red:      "#F7504F",
  yellow:   "#F7B94F",
  text:     "#E8EAF0",
  muted:    "#6B7280",
  card:     "#181B26",
};

const PIE_COLORS = [C.accent, C.green, C.yellow, "#A78BFA", "#F472B6"];

// ── Sample seed data ───────────────────────────────────────────
const SEED = [
  { date: "Jun 1",  channel: "Meta",   spend: 4200, impressions: 310000, clicks: 9200,  conversions: 184 },
  { date: "Jun 2",  channel: "Google", spend: 3100, impressions: 240000, clicks: 7800,  conversions: 156 },
  { date: "Jun 3",  channel: "Meta",   spend: 4500, impressions: 325000, clicks: 9800,  conversions: 210 },
  { date: "Jun 4",  channel: "TikTok", spend: 1800, impressions: 198000, clicks: 5400,  conversions: 88  },
  { date: "Jun 5",  channel: "Google", spend: 3400, impressions: 255000, clicks: 8300,  conversions: 175 },
  { date: "Jun 6",  channel: "Meta",   spend: 5100, impressions: 370000, clicks: 11200, conversions: 248 },
  { date: "Jun 7",  channel: "TikTok", spend: 2200, impressions: 230000, clicks: 6100,  conversions: 102 },
  { date: "Jun 8",  channel: "Google", spend: 2900, impressions: 210000, clicks: 7200,  conversions: 144 },
  { date: "Jun 9",  channel: "Meta",   spend: 4800, impressions: 345000, clicks: 10400, conversions: 228 },
  { date: "Jun 10", channel: "TikTok", spend: 2600, impressions: 275000, clicks: 7000,  conversions: 118 },
];

// ── Helpers ────────────────────────────────────────────────────
const fmt = {
  currency: (v) => v >= 1000 ? `$${(v/1000).toFixed(1)}k` : `$${v}`,
  pct:      (v) => `${v.toFixed(2)}%`,
  num:      (v) => v >= 1000 ? `${(v/1000).toFixed(1)}k` : v,
  x:        (v) => `${v.toFixed(2)}x`,
};

function kpi(data) {
  const spend       = data.reduce((s, r) => s + (+r.spend || 0), 0);
  const impressions = data.reduce((s, r) => s + (+r.impressions || 0), 0);
  const clicks      = data.reduce((s, r) => s + (+r.clicks || 0), 0);
  const conversions = data.reduce((s, r) => s + (+r.conversions || 0), 0);
  const revenue     = data.reduce((s, r) => s + (+r.revenue || conversions * 28), 0);
  const ctr         = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const cpa         = conversions > 0 ? spend / conversions : 0;
  const roas        = spend > 0 ? revenue / spend : 0;
  const cvr         = clicks > 0 ? (conversions / clicks) * 100 : 0;
  return { spend, impressions, clicks, conversions, revenue, ctr, cpa, roas, cvr };
}

function byChannel(data) {
  const map = {};
  data.forEach(r => {
    const ch = r.channel || "Unknown";
    if (!map[ch]) map[ch] = { channel: ch, spend: 0, clicks: 0, conversions: 0, impressions: 0 };
    map[ch].spend       += +r.spend || 0;
    map[ch].clicks      += +r.clicks || 0;
    map[ch].conversions += +r.conversions || 0;
    map[ch].impressions += +r.impressions || 0;
  });
  return Object.values(map);
}

// ── Sub-components ─────────────────────────────────────────────
function KPICard({ label, value, sub, trend }) {
  const trendColor = trend === "up" ? C.green : trend === "down" ? C.red : C.muted;
  return (
    <div style={{
      background: C.card, border: `1px solid ${C.border}`, borderRadius: 10,
      padding: "18px 20px", display: "flex", flexDirection: "column", gap: 6,
    }}>
      <span style={{ fontSize: 11, color: C.muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>{label}</span>
      <span style={{ fontSize: 26, fontWeight: 700, color: C.text, lineHeight: 1 }}>{value}</span>
      {sub && <span style={{ fontSize: 12, color: trendColor }}>{sub}</span>}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <p style={{ fontSize: 12, color: C.muted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>{title}</p>
      {children}
    </div>
  );
}

const TT = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: 8, padding: "10px 14px", fontSize: 12 }}>
      <p style={{ color: C.muted, marginBottom: 6 }}>{label}</p>
      {payload.map(p => (
        <p key={p.name} style={{ color: p.color || C.text }}>
          {p.name}: <strong>{typeof p.value === "number" ? p.value.toLocaleString() : p.value}</strong>
        </p>
      ))}
    </div>
  );
};

// ── Main App ───────────────────────────────────────────────────
export default function App() {
  const [data, setData]         = useState(SEED);
  const [view, setView]         = useState("overview"); // overview | channels | table
  const [drag, setDrag]         = useState(false);
  const [error, setError]       = useState("");
  const [fileName, setFileName] = useState("Sample data loaded");

  const metrics    = useMemo(() => kpi(data), [data]);
  const channels   = useMemo(() => byChannel(data), [data]);

  // Trend lines: group by date keeping only common numeric fields
  const trendData = useMemo(() => {
    const map = {};
    data.forEach(r => {
      const d = r.date || r.Date || r.day || "—";
      if (!map[d]) map[d] = { date: d, spend: 0, clicks: 0, conversions: 0, impressions: 0 };
      map[d].spend       += +r.spend || 0;
      map[d].clicks      += +r.clicks || 0;
      map[d].conversions += +r.conversions || 0;
      map[d].impressions += +r.impressions || 0;
    });
    return Object.values(map);
  }, [data]);

  const parseCSV = useCallback((file) => {
    setError("");
    Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete: ({ data: rows, errors }) => {
        if (errors.length) { setError("CSV parse error: " + errors[0].message); return; }
        if (!rows.length)  { setError("CSV is empty."); return; }
        const lower = Object.keys(rows[0]).map(k => k.toLowerCase());
        const needsOneOf = ["spend","clicks","impressions","conversions","revenue"];
        const hasAny = needsOneOf.some(f => lower.includes(f));
        if (!hasAny) { setError("CSV needs at least one of: spend, clicks, impressions, conversions, revenue"); return; }
        // normalize keys to lowercase
        const normalized = rows.map(r => {
          const n = {};
          Object.entries(r).forEach(([k, v]) => { n[k.toLowerCase().trim()] = v; });
          return n;
        });
        setData(normalized);
        setFileName(file.name);
      },
      error: (e) => setError("Could not read file: " + e.message),
    });
  }, []);

  const onDrop = useCallback((e) => {
    e.preventDefault(); setDrag(false);
    const file = e.dataTransfer.files[0];
    if (file) parseCSV(file);
  }, [parseCSV]);

  const onInput = (e) => {
    const file = e.target.files[0];
    if (file) parseCSV(file);
    e.target.value = "";
  };

  const TAB = (label, id) => (
    <button
      onClick={() => setView(id)}
      style={{
        background: view === id ? C.accent : "transparent",
        color:      view === id ? "#fff" : C.muted,
        border:     "none", borderRadius: 6, padding: "6px 14px",
        fontSize: 12, fontWeight: 600, cursor: "pointer", transition: "all 0.15s",
        letterSpacing: "0.04em",
      }}
    >{label}</button>
  );

  return (
    <div style={{
      fontFamily: "'Inter', 'Segoe UI', sans-serif",
      background: C.bg, minHeight: "100vh", color: C.text,
      padding: "0 0 60px 0",
    }}>
      {/* Header */}
      <div style={{
        borderBottom: `1px solid ${C.border}`, padding: "18px 28px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        position: "sticky", top: 0, background: C.bg, zIndex: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 8, height: 8, borderRadius: "50%",
            background: C.accent, boxShadow: `0 0 8px ${C.accent}`,
          }} />
          <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: "-0.02em" }}>Marketing Analytics</span>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          {TAB("Overview", "overview")}
          {TAB("Channels", "channels")}
          {TAB("Raw Data", "table")}
        </div>
      </div>

      <div style={{ maxWidth: 960, margin: "0 auto", padding: "28px 20px 0" }}>

        {/* Upload zone */}
        <div
          onDrop={onDrop}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          style={{
            border: `2px dashed ${drag ? C.accent : C.border}`,
            borderRadius: 10, padding: "16px 20px", marginBottom: 28,
            background: drag ? C.accentLo : C.surface,
            display: "flex", alignItems: "center", justifyContent: "space-between",
            transition: "all 0.15s", flexWrap: "wrap", gap: 10,
          }}
        >
          <div>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>
              {drag ? "Drop CSV here" : fileName}
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 11, color: C.muted }}>
              Columns: date, channel, spend, impressions, clicks, conversions, revenue (any subset works)
            </p>
            {error && <p style={{ margin: "6px 0 0", fontSize: 12, color: C.red }}>{error}</p>}
          </div>
          <label style={{
            background: C.accent, color: "#fff", padding: "8px 16px",
            borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: "pointer",
            whiteSpace: "nowrap",
          }}>
            Upload CSV
            <input type="file" accept=".csv" onChange={onInput} style={{ display: "none" }} />
          </label>
        </div>

        {/* ── OVERVIEW ── */}
        {view === "overview" && (
          <>
            <Section title="Key Metrics">
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
                <KPICard label="Total Spend"       value={fmt.currency(metrics.spend)}       sub={`${data.length} rows`} />
                <KPICard label="Impressions"        value={fmt.num(metrics.impressions)}      />
                <KPICard label="Clicks"             value={fmt.num(metrics.clicks)}           />
                <KPICard label="Conversions"        value={metrics.conversions.toLocaleString()} />
                <KPICard label="CTR"                value={fmt.pct(metrics.ctr)}              trend={metrics.ctr > 3 ? "up" : "down"} sub={metrics.ctr > 3 ? "Above avg" : "Below avg"} />
                <KPICard label="CPA"                value={fmt.currency(metrics.cpa)}         trend={metrics.cpa < 30 ? "up" : "down"} sub={metrics.cpa < 30 ? "Efficient" : "High cost"} />
                <KPICard label="ROAS"               value={fmt.x(metrics.roas)}               trend={metrics.roas >= 2 ? "up" : "down"} sub={metrics.roas >= 2 ? "Profitable" : "Review spend"} />
                <KPICard label="Conv. Rate"         value={fmt.pct(metrics.cvr)}              />
              </div>
            </Section>

            <Section title="Spend & Conversions Over Time">
              <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "20px 10px" }}>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={trendData}>
                    <CartesianGrid stroke={C.border} strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="left"  tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<TT />} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 12 }} />
                    <Line yAxisId="left"  type="monotone" dataKey="spend"       stroke={C.accent} strokeWidth={2} dot={false} name="Spend ($)" />
                    <Line yAxisId="right" type="monotone" dataKey="conversions" stroke={C.green}  strokeWidth={2} dot={false} name="Conversions" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Section>

            <Section title="Clicks Over Time">
              <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "20px 10px" }}>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={trendData}>
                    <CartesianGrid stroke={C.border} strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<TT />} />
                    <Bar dataKey="clicks" fill={C.accent} radius={[4, 4, 0, 0]} name="Clicks" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Section>
          </>
        )}

        {/* ── CHANNELS ── */}
        {view === "channels" && (
          <>
            <Section title="Spend by Channel">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "20px 10px" }}>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={channels} layout="vertical">
                      <CartesianGrid stroke={C.border} strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="channel" tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={60} />
                      <Tooltip content={<TT />} />
                      <Bar dataKey="spend" fill={C.accent} radius={[0, 4, 4, 0]} name="Spend ($)" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 20, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <PieChart width={200} height={200}>
                    <Pie data={channels} dataKey="spend" nameKey="channel" cx="50%" cy="50%" outerRadius={80} label={({ channel, percent }) => `${channel} ${(percent*100).toFixed(0)}%`} labelLine={false}>
                      {channels.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip content={<TT />} />
                  </PieChart>
                </div>
              </div>
            </Section>

            <Section title="Channel Breakdown">
              <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, overflow: "hidden" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                      {["Channel","Spend","Impressions","Clicks","CTR","Conversions","CPA"].map(h => (
                        <th key={h} style={{ padding: "12px 16px", textAlign: "left", color: C.muted, fontWeight: 600, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {channels.map((ch, i) => {
                      const ctr = ch.impressions > 0 ? (ch.clicks / ch.impressions * 100) : 0;
                      const cpa = ch.conversions > 0 ? ch.spend / ch.conversions : 0;
                      return (
                        <tr key={i} style={{ borderBottom: `1px solid ${C.border}` }}>
                          <td style={{ padding: "12px 16px", fontWeight: 600 }}>
                            <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: PIE_COLORS[i % PIE_COLORS.length], marginRight: 8 }} />
                            {ch.channel}
                          </td>
                          <td style={{ padding: "12px 16px", color: C.accent, fontWeight: 600 }}>{fmt.currency(ch.spend)}</td>
                          <td style={{ padding: "12px 16px", color: C.muted }}>{fmt.num(ch.impressions)}</td>
                          <td style={{ padding: "12px 16px" }}>{fmt.num(ch.clicks)}</td>
                          <td style={{ padding: "12px 16px", color: ctr > 3 ? C.green : C.yellow }}>{fmt.pct(ctr)}</td>
                          <td style={{ padding: "12px 16px" }}>{ch.conversions.toLocaleString()}</td>
                          <td style={{ padding: "12px 16px", color: cpa < 30 ? C.green : C.red }}>{fmt.currency(cpa)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section title="Conversions by Channel">
              <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "20px 10px" }}>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={channels}>
                    <CartesianGrid stroke={C.border} strokeDasharray="3 3" />
                    <XAxis dataKey="channel" tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: C.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<TT />} />
                    <Bar dataKey="conversions" radius={[4, 4, 0, 0]} name="Conversions">
                      {channels.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Section>
          </>
        )}

        {/* ── RAW DATA TABLE ── */}
        {view === "table" && (
          <Section title={`Raw Data — ${data.length} rows`}>
            <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, overflow: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                    {Object.keys(data[0] || {}).map(k => (
                      <th key={k} style={{ padding: "10px 14px", textAlign: "left", color: C.muted, fontWeight: 600, fontSize: 11, textTransform: "uppercase", whiteSpace: "nowrap", letterSpacing: "0.06em" }}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.slice(0, 200).map((row, i) => (
                    <tr key={i} style={{ borderBottom: `1px solid ${C.border}`, background: i % 2 === 0 ? "transparent" : "#ffffff04" }}>
                      {Object.values(row).map((v, j) => (
                        <td key={j} style={{ padding: "9px 14px", color: C.text, whiteSpace: "nowrap" }}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.length > 200 && (
                <p style={{ padding: "12px 16px", fontSize: 12, color: C.muted, borderTop: `1px solid ${C.border}`, margin: 0 }}>
                  Showing first 200 of {data.length} rows.
                </p>
              )}
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}

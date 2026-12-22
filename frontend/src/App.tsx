import { useState } from "react";
import { QueryClient, QueryClientProvider, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from "recharts";
import { login, fetchServices, fetchMetrics, fetchAlerts, ackAlert } from "./api";

const qc = new QueryClient();

export default function Root() {
  return <QueryClientProvider client={qc}><App /></QueryClientProvider>;
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem("nexusgrid_token") || "");
  const [selectedSvc, setSelectedSvc] = useState<string | null>(null);

  if (!token) return <LoginPage onLogin={setToken} />;
  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <nav className="bg-gray-900 border-b border-gray-800 px-6 py-3 flex items-center justify-between">
        <span className="text-cyan-400 font-bold text-lg">NexusGrid</span>
        <button onClick={() => { localStorage.removeItem("nexusgrid_token"); setToken(""); }}
          className="text-xs text-gray-400 hover:text-gray-200">Logout</button>
      </nav>
      <div className="max-w-7xl mx-auto p-6 grid grid-cols-3 gap-6">
        <div className="col-span-2 space-y-6">
          <ServicesGrid onSelect={setSelectedSvc} selected={selectedSvc} />
          {selectedSvc && <MetricsPanel serviceId={selectedSvc} />}
        </div>
        <AlertsPanel />
      </div>
    </div>
  );
}

function LoginPage({ onLogin }: { onLogin: (t: string) => void }) {
  const [u, setU] = useState("admin");
  const [p, setP] = useState("admin");
  const [err, setErr] = useState("");
  const submit = async () => {
    try { const d = await login(u, p); onLogin(d.token); } catch { setErr("Invalid credentials"); }
  };
  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-8 w-80">
        <h1 className="text-cyan-400 text-2xl font-bold mb-6 text-center">NexusGrid</h1>
        <input value={u} onChange={e => setU(e.target.value)} placeholder="Username"
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 mb-3 text-gray-100 focus:outline-none focus:border-cyan-500" />
        <input type="password" value={p} onChange={e => setP(e.target.value)} placeholder="Password"
          onKeyDown={e => e.key === "Enter" && submit()}
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 mb-4 text-gray-100 focus:outline-none focus:border-cyan-500" />
        {err && <p className="text-red-400 text-sm mb-3">{err}</p>}
        <button onClick={submit} className="w-full bg-cyan-700 hover:bg-cyan-600 text-white font-semibold py-2 rounded-lg">Sign In</button>
        <p className="text-xs text-gray-500 text-center mt-3">Default: admin / admin</p>
      </div>
    </div>
  );
}

const statusColor: Record<string, string> = {
  healthy: "bg-green-900/60 text-green-400 border-green-800",
  degraded: "bg-yellow-900/60 text-yellow-400 border-yellow-800",
  down: "bg-red-900/60 text-red-400 border-red-800",
};

function ServicesGrid({ onSelect, selected }: { onSelect: (id: string) => void; selected: string | null }) {
  const { data: svcs = [], isLoading } = useQuery({ queryKey: ["services"], queryFn: fetchServices, refetchInterval: 15000 });
  if (isLoading) return <div className="text-gray-400 py-8 text-center">Loading services…</div>;
  return (
    <div>
      <h2 className="text-sm font-semibold text-gray-400 mb-3">Services ({svcs.length})</h2>
      <div className="grid grid-cols-2 gap-3">
        {svcs.map((s: any) => (
          <div key={s.id} onClick={() => onSelect(s.id)}
            className={`bg-gray-900 border rounded-xl p-4 cursor-pointer hover:border-cyan-700 transition-colors ${selected === s.id ? "border-cyan-600" : "border-gray-800"}`}>
            <div className="flex items-center justify-between mb-2">
              <span className="font-medium text-sm">{s.name}</span>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${statusColor[s.status] || ""}`}>{s.status}</span>
            </div>
            <div className="text-xs text-gray-500">{s.region} · v{s.version}</div>
            <div className="flex gap-1 mt-2 flex-wrap">
              {s.tags?.map((t: string) => <span key={t} className="text-xs bg-gray-800 text-gray-400 px-2 py-0.5 rounded">{t}</span>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MetricsPanel({ serviceId }: { serviceId: string }) {
  const { data: pts = [] } = useQuery({ queryKey: ["metrics", serviceId], queryFn: () => fetchMetrics(serviceId) });
  const chartData = pts.slice(-48).map((p: any) => ({
    t: new Date(p.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    CPU: +p.cpu.toFixed(1),
    RAM: +p.ram.toFixed(1),
    RPS: +p.req_rate.toFixed(0),
  }));
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
      <h3 className="text-sm font-semibold text-gray-400 mb-4">Metrics — last 4h</h3>
      <div className="mb-4">
        <p className="text-xs text-gray-500 mb-2">CPU & RAM %</p>
        <ResponsiveContainer width="100%" height={160}>
          <LineChart data={chartData}>
            <XAxis dataKey="t" tick={{ fontSize: 10, fill: "#6b7280" }} interval={11} />
            <YAxis tick={{ fontSize: 10, fill: "#6b7280" }} domain={[0, 100]} />
            <Tooltip contentStyle={{ background: "#1f2937", border: "none", fontSize: 11 }} />
            <Line type="monotone" dataKey="CPU" stroke="#06b6d4" dot={false} strokeWidth={1.5} />
            <Line type="monotone" dataKey="RAM" stroke="#a78bfa" dot={false} strokeWidth={1.5} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-gray-500 mb-2">Req/s</p>
      <ResponsiveContainer width="100%" height={120}>
        <BarChart data={chartData}>
          <XAxis dataKey="t" tick={{ fontSize: 10, fill: "#6b7280" }} interval={11} />
          <YAxis tick={{ fontSize: 10, fill: "#6b7280" }} />
          <Tooltip contentStyle={{ background: "#1f2937", border: "none", fontSize: 11 }} />
          <Bar dataKey="RPS" fill="#0891b2" radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const sevColor: Record<string, string> = {
  critical: "border-red-700 bg-red-950/40",
  warning: "border-yellow-700 bg-yellow-950/40",
  info: "border-blue-700 bg-blue-950/40",
};

function AlertsPanel() {
  const qclient = useQueryClient();
  const { data: alts = [] } = useQuery({ queryKey: ["alerts"], queryFn: fetchAlerts, refetchInterval: 10000 });
  const ack = useMutation({ mutationFn: ackAlert, onSuccess: () => qclient.invalidateQueries({ queryKey: ["alerts"] }) });
  return (
    <div>
      <h2 className="text-sm font-semibold text-gray-400 mb-3">Alerts ({alts.filter((a: any) => !a.ack).length} active)</h2>
      <div className="space-y-3">
        {alts.map((a: any) => (
          <div key={a.id} className={`border rounded-xl p-3 ${sevColor[a.severity] || ""} ${a.ack ? "opacity-40" : ""}`}>
            <div className="flex items-start justify-between gap-2 mb-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-gray-300">{a.severity}</span>
              {!a.ack && <button onClick={() => ack.mutate(a.id)} className="text-xs text-gray-400 hover:text-gray-200">Ack</button>}
            </div>
            <p className="text-sm text-gray-200">{a.message}</p>
            <p className="text-xs text-gray-500 mt-1">{new Date(a.triggered).toLocaleString()}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

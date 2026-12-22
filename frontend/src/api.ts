const BASE = "http://localhost:3001";

function authHeader() {
  const tok = localStorage.getItem("nexusgrid_token");
  return tok ? { Authorization: `Bearer ${tok}` } : {};
}

export async function login(username: string, password: string) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error("Invalid credentials");
  const data = await res.json();
  localStorage.setItem("nexusgrid_token", data.token);
  return data;
}

export async function fetchServices() {
  const res = await fetch(`${BASE}/api/services`, { headers: authHeader() });
  if (res.status === 401) throw new Error("Unauthorized");
  return res.json();
}

export async function fetchMetrics(serviceId: string) {
  const res = await fetch(`${BASE}/api/services/${serviceId}/metrics`, { headers: authHeader() });
  return res.json();
}

export async function fetchAlerts() {
  const res = await fetch(`${BASE}/api/alerts`, { headers: authHeader() });
  return res.json();
}

export async function ackAlert(alertId: string) {
  const res = await fetch(`${BASE}/api/alerts/${alertId}/ack`, {
    method: "POST",
    headers: authHeader(),
  });
  return res.json();
}

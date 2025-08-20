import React, { createContext, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Link as RouterLink, useNavigate, useParams, useLocation } from "react-router-dom";
import {
  AppBar,
  Box,
  Toolbar,
  Typography,
  Container,
  Paper,
  TextField,
  Button,
  IconButton,
  Stack,
  Card,
  CardContent,
  CardActions,
  Link,
  Chip,
  Alert,
  Snackbar,
  Tooltip,
  Divider,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  Tabs,
  Tab
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import './App.css';



const LEVELS = { INFO: "INFO", WARN: "WARN", ERROR: "ERROR" };

const KEY_LOGS = "campus_logger_logs_v1";
const Logger = {
  _write(entry) {
    try {
      const existing = JSON.parse(localStorage.getItem(KEY_LOGS) || "[]");
      existing.push(entry);
      localStorage.setItem(KEY_LOGS, JSON.stringify(existing));
    } catch (_) {
    }
  },
  log(event, level = LEVELS.INFO, meta = {}) {
    const ts = new Date().toISOString();
    const safeMeta = sanitize(meta);
    Logger._write({ ts, level, event, meta: safeMeta });
  },
  getAll() {
    try {
      return JSON.parse(localStorage.getItem(KEY_LOGS) || "[]");
    } catch {
      return [];
    }
  },
  clear() {
    localStorage.removeItem(KEY_LOGS);
  }
};

function sanitize(obj) {
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return {};
  }
}


const KEY_LINKS = "url_shortener_links_v2"; 

const initialState = {
  links: /** @type {Record<string, LinkRecord>} */ (loadLinks())
};

function loadLinks() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_LINKS) || "{}");
    return raw;
  } catch {
    return {};
  }
}

function persistLinks(links) {
  localStorage.setItem(KEY_LINKS, JSON.stringify(links));
}


/**
 * @typedef ClickRecord
 * @prop {string} ts ISO timestamp
 * @prop {string} source e.g., referrer or "direct"
 * @prop {string} approxLocation coarse location (timezone/locale)
 */

/**
 * @typedef LinkRecord
 * @prop {string} code
 * @prop {string} longUrl
 * @prop {string} createdAt ISO
 * @prop {string} expiresAt ISO
 * @prop {ClickRecord[]} clicks
 */

const ACTIONS = {
  CREATE_LINKS: "CREATE_LINKS",
  REGISTER_CLICK: "REGISTER_CLICK",
  CLEAR_EXPIRED: "CLEAR_EXPIRED"
};

function rootReducer(state, action) {
  switch (action.type) {
    case ACTIONS.CREATE_LINKS: {
      const { records } = action.payload; 
      const updated = { ...state.links };
      for (const rec of records) {
        updated[rec.code] = rec;
      }
      persistLinks(updated);
      return { ...state, links: updated };
    }
    case ACTIONS.REGISTER_CLICK: {
      const { code, click } = action.payload; 
      const existing = state.links[code];
      if (!existing) return state;
      const updated = {
        ...state.links,
        [code]: { ...existing, clicks: [...existing.clicks, click] }
      };
      persistLinks(updated);
      return { ...state, links: updated };
    }
    case ACTIONS.CLEAR_EXPIRED: {
      const now = Date.now();
      const updated = Object.fromEntries(
        Object.entries(state.links).filter(([, v]) => new Date(v.expiresAt).getTime() > now)
      );
      persistLinks(updated);
      return { ...state, links: updated };
    }
    default:
      return state;
  }
}

const StoreCtx = createContext(null);
function StoreProvider({ children }) {
  const [state, baseDispatch] = useReducer(rootReducer, initialState);

  const dispatch = (action) => {
    Logger.log("dispatch_action", LEVELS.INFO, { type: action?.type, payload: action?.payload ? { ...action.payload, records: undefined } : undefined });
    baseDispatch(action);
  };

  const value = useMemo(() => ({ state, dispatch }), [state]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}



const DEFAULT_VALID_MINUTES = 30;

function isValidUrl(str) {
  try {
    const u = new URL(str);
    return !!u.protocol && !!u.host;
  } catch {
    return false;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function addMinutesIso(minutes) {
  const d = new Date();
  d.setMinutes(d.getMinutes() + minutes);
  return d.toISOString();
}

function randomCode(len = 6) {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let out = "";
  const arr = new Uint32Array(len);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(arr);
    for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
  } else {
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function validateShortcode(sc) {
  if (!sc) return { ok: true };
  if (sc.length < 3 || sc.length > 24) return { ok: false, msg: "Shortcode must be 3–24 chars" };
  if (!/^[a-zA-Z0-9_-]+$/.test(sc)) return { ok: false, msg: "Shortcode must be alphanumeric, dash or underscore" };
  return { ok: true };
}

function buildShortUrl(code) {
  return `${window.location.origin}/${code}`; 
}

function approxLocationFromBrowser() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UnknownTZ";
  const lang = navigator.language || "en";
  return `${tz} • ${lang}`; 
}



function Layout({ children }) {
  const location = useLocation();
  const [tab, setTab] = useState(location.pathname.startsWith("/stats") ? 1 : 0);

  useEffect(() => {
    setTab(location.pathname.startsWith("/stats") ? 1 : 0);
  }, [location.pathname]);

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#0f172a" }}>
      <AppBar position="sticky" color="default" sx={{ bgcolor: "#111827", color: "#fff" }}>
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 700 }}>
            URL Shortener ⚡️
          </Typography>
          <Tabs value={tab} onChange={(e, v) => setTab(v)} textColor="inherit" indicatorColor="secondary">
            <Tab component={RouterLink} to="/shorten" label="Shorten" />
            <Tab component={RouterLink} to="/stats" label="Statistics" />
          </Tabs>
        </Toolbar>
      </AppBar>
      <Container maxWidth="md" sx={{ py: 4 }}>{children}</Container>
      <Box sx={{ p: 2, textAlign: "center", color: "#9CA3AF" }}>
        <Typography variant="caption">Runs only on http://localhost:3000 • Client-side demo • No server</Typography>
      </Box>
    </Box>
  );
}

function ShortenPage() {
  const { state, dispatch } = useStore();
  const [rows, setRows] = useState([{ id: 1 }, { id: 2 }]);
  const [inputs, setInputs] = useState({}); 
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState([]);
  const [toast, setToast] = useState("");

  const addRow = () => {
    if (rows.length >= 5) return;
    const maxId = rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    setRows([...rows, { id: maxId }]);
  };
  const removeRow = (id) => {
    setRows(rows.filter((r) => r.id !== id));
    setInputs((prev) => { const cp = { ...prev }; delete cp[id]; return cp; });
  };

  const handleChange = (id, key, val) => {
    setInputs((prev) => ({ ...prev, [id]: { ...prev[id], [key]: val } }));
  };

  const validateAll = () => {
    const newErr = {};
    const usedCodes = new Set(Object.keys(state.links));
    for (const r of rows) {
      const v = inputs[r.id] || {};
      if (!v.url || !isValidUrl(v.url)) newErr[r.id] = (newErr[r.id] || []).concat("Enter a valid URL");
      if (v.minutes && (!/^\d+$/.test(String(v.minutes)) || Number(v.minutes) <= 0)) newErr[r.id] = (newErr[r.id] || []).concat("Validity must be a positive integer (minutes)");
      if (v.shortcode) {
        const scVal = validateShortcode(String(v.shortcode).trim());
        if (!scVal.ok) newErr[r.id] = (newErr[r.id] || []).concat(scVal.msg);
        else if (usedCodes.has(v.shortcode)) newErr[r.id] = (newErr[r.id] || []).concat("Shortcode already exists");
      }
    }
    setErrors(newErr);
    return Object.keys(newErr).length === 0;
  };

  const onSubmit = () => {
    setResult([]);
    if (!validateAll()) {
      Logger.log("validation_failed", LEVELS.WARN, { errors });
      return;
    }

    const used = new Set(Object.keys(state.links));
    const created = [];

    for (const r of rows) {
      const v = inputs[r.id] || {};
      const minutes = v.minutes ? parseInt(v.minutes, 10) : DEFAULT_VALID_MINUTES;
      let code = (v.shortcode || "").trim();
      if (!code) {
        let attempt = 0;
        do {
          code = randomCode(6 + Math.min(attempt, 2));
          attempt++;
        } while (used.has(code) && attempt < 8);
        if (used.has(code)) {
          code = `${code}-${randomCode(2)}`;
        }
      }
      used.add(code);
      const rec = /** @type {LinkRecord} */ ({
        code,
        longUrl: v.url,
        createdAt: nowIso(),
        expiresAt: addMinutesIso(minutes),
        clicks: []
      });
      created.push(rec);
    }

    dispatch({ type: ACTIONS.CREATE_LINKS, payload: { records: created } });
    Logger.log("links_created", LEVELS.INFO, { count: created.length });
    setResult(created);
    setToast("Short links created");
  };

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast("Copied to clipboard");
      Logger.log("copied_to_clipboard", LEVELS.INFO, { textLen: text.length });
    } catch {
      setToast("Copy failed");
      Logger.log("copy_failed", LEVELS.ERROR);
    }
  };

  return (
    <Layout>
      <Paper elevation={6} sx={{ p: 3, bgcolor: "#111827", color: "#fff" }}>
        <Typography variant="h5" sx={{ mb: 1, fontWeight: 700 }}>Shorten up to 5 URLs</Typography>
        <Typography variant="body2" sx={{ mb: 3, color: "#9CA3AF" }}>
          Optional fields: validity (minutes, defaults to 30) and preferred shortcode.
        </Typography>

        <Stack spacing={2}>
          {rows.map((row, idx) => {
            const v = inputs[row.id] || {};
            const err = errors[row.id]?.join("; ");
            return (
              <Card key={row.id} sx={{ bgcolor: "#0b1220", borderRadius: 3 }}>
                <CardContent>
                  <Stack spacing={2}>
                    {err && <Alert severity="error">{err}</Alert>}
                    <TextField fullWidth label="Original URL" variant="filled" value={v.url || ""} onChange={(e) => handleChange(row.id, "url", e.target.value)} InputLabelProps={{ style: { color: "#9CA3AF" } }} inputProps={{ "data-testid": `url-${row.id}` }} sx={{ input: { color: "#fff" } }} />
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                      <TextField label="Validity (minutes)" type="number" variant="filled" value={v.minutes || ""} onChange={(e) => handleChange(row.id, "minutes", e.target.value)} InputLabelProps={{ style: { color: "#9CA3AF" } }} sx={{ flex: 1, input: { color: "#fff" } }} />
                      <TextField label="Preferred Shortcode (optional)" variant="filled" value={v.shortcode || ""} onChange={(e) => handleChange(row.id, "shortcode", e.target.value)} InputLabelProps={{ style: { color: "#9CA3AF" } }} sx={{ flex: 1, input: { color: "#fff" } }} />
                    </Stack>
                  </Stack>
                </CardContent>
                <CardActions sx={{ justifyContent: "space-between", px: 2, pb: 2 }}>
                  <Chip label={`Row ${idx + 1}`} color="primary" variant="outlined" />
                  <Tooltip title="Remove row">
                    <span>
                      <IconButton onClick={() => removeRow(row.id)} disabled={rows.length <= 1} color="error">
                        <DeleteIcon />
                      </IconButton>
                    </span>
                  </Tooltip>
                </CardActions>
              </Card>
            );
          })}

          <Stack direction="row" spacing={2}>
            <Button variant="outlined" startIcon={<AddIcon />} onClick={addRow} disabled={rows.length >= 5}>Add Row</Button>
            <Button variant="contained" onClick={onSubmit}>Create Short Links</Button>
          </Stack>

          {result.length > 0 && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="h6" sx={{ mb: 1 }}>Created Links</Typography>
              <TableContainer component={Paper} sx={{ bgcolor: "#0b1220" }}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ color: "#9CA3AF" }}>Original URL</TableCell>
                      <TableCell sx={{ color: "#9CA3AF" }}>Short URL</TableCell>
                      <TableCell sx={{ color: "#9CA3AF" }}>Expires</TableCell>
                      <TableCell sx={{ color: "#9CA3AF" }}>Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {result.map((r) => (
                      <TableRow key={r.code}>
                        <TableCell sx={{ color: "#fff", maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis" }}>{r.longUrl}</TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Link component={RouterLink} to={`/${r.code}`} underline="hover" sx={{ color: "#93C5FD" }}>{buildShortUrl(r.code)}</Link>
                            <IconButton size="small" onClick={() => copy(buildShortUrl(r.code))}><ContentCopyIcon fontSize="small" /></IconButton>
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ color: "#fff" }}>{new Date(r.expiresAt).toLocaleString()}</TableCell>
                        <TableCell>
                          <Button component={RouterLink} to="/stats" size="small" variant="outlined">View Stats</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}
        </Stack>
      </Paper>
      <Snackbar open={!!toast} autoHideDuration={2500} onClose={() => setToast("")}> 
        <Alert severity="success" sx={{ width: "100%" }}>{toast}</Alert>
      </Snackbar>
    </Layout>
  );
}

function StatsPage() {
  const { state } = useStore();
  const links = Object.values(state.links).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return (
    <Layout>
      <Paper elevation={6} sx={{ p: 3, bgcolor: "#111827", color: "#fff" }}>
        <Typography variant="h5" sx={{ mb: 2, fontWeight: 700 }}>Short Links Statistics</Typography>
        {links.length === 0 ? (
          <Alert severity="info">No links yet. Create some from the Shorten tab.</Alert>
        ) : (
          <Stack spacing={2}>
            {links.map((l) => (
              <Card key={l.code} sx={{ bgcolor: "#0b1220", borderRadius: 3 }}>
                <CardContent>
                  <Stack spacing={1}>
                    <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ xs: "flex-start", sm: "center" }}>
                      <Typography variant="h6" sx={{ wordBreak: "break-all" }}>{l.longUrl}</Typography>
                      <Chip label={`${l.clicks.length} clicks`} color="primary" />
                    </Stack>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="body2" sx={{ color: "#9CA3AF" }}>Short URL:</Typography>
                      <Link component={RouterLink} to={`/${l.code}`} underline="hover" sx={{ color: "#93C5FD" }}>{buildShortUrl(l.code)}</Link>
                    </Stack>
                    <Typography variant="body2" sx={{ color: "#9CA3AF" }}>
                      Created: {new Date(l.createdAt).toLocaleString()} • Expires: {new Date(l.expiresAt).toLocaleString()}
                    </Typography>
                    <Divider sx={{ my: 1 }} />
                    {l.clicks.length === 0 ? (
                      <Typography variant="body2" sx={{ color: "#9CA3AF" }}>No clicks yet.</Typography>
                    ) : (
                      <TableContainer component={Paper} sx={{ bgcolor: "#0b1220" }}>
                        <Table size="small">
                          <TableHead>
                            <TableRow>
                              <TableCell sx={{ color: "#9CA3AF" }}>Timestamp</TableCell>
                              <TableCell sx={{ color: "#9CA3AF" }}>Source</TableCell>
                              <TableCell sx={{ color: "#9CA3AF" }}>Approx Location</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {l.clicks.map((c, i) => (
                              <TableRow key={i}>
                                <TableCell sx={{ color: "#fff" }}>{new Date(c.ts).toLocaleString()}</TableCell>
                                <TableCell sx={{ color: "#fff" }}>{c.source}</TableCell>
                                <TableCell sx={{ color: "#fff" }}>{c.approxLocation}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Stack>
        )}
      </Paper>
    </Layout>
  );
}

function RedirectPage() {
  const { state, dispatch } = useStore();
  const { code } = useParams();
  const navigate = useNavigate();

  useEffect(() => {
    if (!code) return;
    const record = state.links[code];

    if (!record) {
      Logger.log("redirect_not_found", LEVELS.WARN, { code });
      navigate("/shorten", { replace: true, state: { error: "Short link not found" } });
      return;
    }

    const now = Date.now();
    const expiry = new Date(record.expiresAt).getTime();
    if (now >= expiry) {
      Logger.log("redirect_expired", LEVELS.WARN, { code });
      navigate("/shorten", { replace: true, state: { error: "Short link has expired" } });
      return;
    }

    const click = {
      ts: new Date().toISOString(),
      source: document.referrer ? new URL(document.referrer).host : "direct",
      approxLocation: approxLocationFromBrowser()
    };
    dispatch({ type: ACTIONS.REGISTER_CLICK, payload: { code, click } });
    Logger.log("click_registered", LEVELS.INFO, { code });

    window.location.href = record.longUrl;
  }, [code]);

  return (
    <Layout>
      <Paper elevation={6} sx={{ p: 3, bgcolor: "#111827", color: "#fff" }}>
        <Typography variant="h6">Redirecting…</Typography>
        <Typography variant="body2" sx={{ color: "#9CA3AF" }}>If you are not redirected, the link may be invalid or blocked by the browser.</Typography>
      </Paper>
    </Layout>
  );
}

function HomeRedirect() {
  const navigate = useNavigate();
  useEffect(() => { navigate("/shorten", { replace: true }); }, []);
  return null;
}

function App() {
  const { dispatch } = useStore();
  const location = useLocation();
  const [snack, setSnack] = useState("");

  useEffect(() => {
    dispatch({ type: ACTIONS.CLEAR_EXPIRED });
  }, [dispatch]);

  useEffect(() => {
    const id = setInterval(() => dispatch({ type: ACTIONS.CLEAR_EXPIRED }), 60_000);
    return () => clearInterval(id);
  }, [dispatch]);

  useEffect(() => {
    if (location.state?.error) setSnack(location.state.error);
  }, [location.state, setSnack]);

  return (
    <>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route path="/shorten" element={<ShortenPage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path=":code" element={<RedirectPage />} />
        <Route path="/:code" element={<RedirectPage />} />
      </Routes>
      <Snackbar open={!!snack} autoHideDuration={3000} onClose={() => setSnack("")}> 
        <Alert severity="error" sx={{ width: "100%" }}>{snack}</Alert>
      </Snackbar>
    </>
  );
}

export default function Root() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StoreProvider>
  );
}

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(<Root />);
}

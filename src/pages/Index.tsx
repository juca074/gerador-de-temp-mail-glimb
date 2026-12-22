"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { supabase } from "@/integrations/supabase/client";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  FAST_REFRESH_SECONDS,
  REFRESH_INTERVAL_SECONDS,
  refreshIntervalSeconds,
  autoRefreshExpired,
} from "@/lib/inbound-domains";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AtSign,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Code2,
  Copy,
  CreditCard,
  Globe,
  UserRound,
  Inbox,
  LoaderCircle,
  Mail,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from "lucide-react";

type Message = { id: string | number; subject: string; from: string; date: string };
type Address = { username: string; domain: string };
type SavedAddress = Address & { savedAt: number };
const MAX_LISTED_MESSAGES = 50;
const fullAddress = (address: Address) => `${address.username}@${address.domain}`;
const randomName = () =>
  `glimb.${Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, "0")).join("")}`;
const safeDocument = (html: string) =>
  `<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><style>html{color-scheme:light}body{font:14px/1.7 Arial,sans-serif;color:#28332f;background:#fff;padding:24px;margin:0;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}a{color:#008b60}pre{white-space:pre-wrap}</style></head><body>${html}</body></html>`;

class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryAfter: number,
  ) {
    super(message);
  }
}
function sanitizeEmail(html: string) {
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: [
      "script",
      "iframe",
      "object",
      "embed",
      "form",
      "input",
      "button",
      "textarea",
      "select",
      "meta",
      "base",
      "link",
      "video",
      "audio",
      "source",
      "img",
    ],
    FORBID_ATTR: ["srcset"],
    ALLOW_DATA_ATTR: false,
  });
}
async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30000),
        }
      : { signal: AbortSignal.timeout(30000) },
  );
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok)
    throw new ApiError(
      data.error || "Não foi possível conectar. Tente novamente.",
      response.status,
      Math.max(15, Number(response.headers.get("Retry-After")) || 15),
    );
  return data;
}

export default function Home() {
  const [view, setView] = useState<"inbox" | "saved">("inbox");
  const [domains, setDomains] = useState<string[]>([]);
  const [domain, setDomain] = useState("");
  const [username, setUsername] = useState("");
  const [active, setActive] = useState<Address | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<Message | null>(null);
  const [html, setHtml] = useState("");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [domainLoading, setDomainLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [toast, setToast] = useState("");
  const [copied, setCopied] = useState(false);
  const [countdown, setCountdown] = useState(REFRESH_INTERVAL_SECONDS);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshExpired, setRefreshExpired] = useState(false);
  const [live, setLive] = useState(false);
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [query, setQuery] = useState("");
  const [help, setHelp] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [mailboxOptions, setMailboxOptions] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const signInUrl = "/conta";
  const activeRef = useRef<Address | null>(null);
  const requestRef = useRef(0);
  const detailRef = useRef(0);
  const refreshRef = useRef(false);
  const switchingRef = useRef(false);
  const nextRefreshRef = useRef(0);
  const failuresRef = useRef(0);
  const cooldownRef = useRef(false);
  // When the open address was last activated: the fast pace counts 15 minutes from here.
  const activatedAtRef = useRef(0);
  const messagesRef = useRef<Message[]>([]);
  const intervalSeconds = useCallback(() => {
    const address = activeRef.current;
    return address
      ? refreshIntervalSeconds(address.domain, activatedAtRef.current, Date.now())
      : REFRESH_INTERVAL_SECONDS;
  }, []);
  const nameInput = useRef<HTMLInputElement>(null);

  const notify = useCallback((text: string) => setToast(text), []);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(""), 3800);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [toast]);

  const fetchDomains = useCallback(async () => {
    setDomainLoading(true);
    setError("");
    try {
      const data = await api<{ domains: string[] }>("/api/domains");
      setDomains(data.domains);
      setDomain((current) =>
        data.domains.includes(current)
          ? current
          : data.domains.includes("glimbmail.app")
            ? "glimbmail.app"
            : data.domains.includes("mailhihi.com")
              ? "mailhihi.com"
              : data.domains[0] || "",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar os domínios.");
    } finally {
      setDomainLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDomains();
    try {
      const stored = JSON.parse(localStorage.getItem("glimb:saved") || "[]");
      if (Array.isArray(stored))
        setSaved(
          stored
            .filter(
              (item) =>
                typeof item.username === "string" &&
                typeof item.domain === "string" &&
                typeof item.savedAt === "number",
            )
            .slice(0, 30),
        );
    } catch {
      /* Browser storage is optional. */
    }
  }, [fetchDomains]);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (active) setSignedIn(!!data.user);
      })
      .catch(() => {
        if (active) setSignedIn(false);
      });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSignedIn(!!session?.user);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const openMailbox = useCallback(
    async (address: Address) => {
      const request = ++requestRef.current;
      ++detailRef.current;
      switchingRef.current = true;
      setLoading(true);
      setError("");
      setSelected(null);
      setHtml("");
      setView("inbox");
      setSidebar(false);
      try {
        const data = await api<{ messages: Message[] }>("/api/mail", address);
        if (request !== requestRef.current) return;
        activeRef.current = address;
        setActive(address);
        setUsername(address.username);
        setDomain(address.domain);
        messagesRef.current = data.messages;
        setMessages(data.messages);
        setQuery("");
        activatedAtRef.current = Date.now();
        setRefreshExpired(false);
        setLive(intervalSeconds() === FAST_REFRESH_SECONDS);
        setCountdown(intervalSeconds());
        nextRefreshRef.current = Date.now() + intervalSeconds() * 1000;
        failuresRef.current = 0;
        cooldownRef.current = false;
        setAutoRefresh(true);
        notify("Endereço pronto para receber e-mails.");
      } catch (err) {
        if (request === requestRef.current)
          setError(err instanceof Error ? err.message : "Não foi possível abrir este endereço.");
      } finally {
        if (request === requestRef.current) {
          setLoading(false);
          switchingRef.current = false;
        }
      }
    },
    [notify, intervalSeconds],
  );

  const createMailbox = (random = false) => {
    const name = random ? randomName() : username.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(name)) {
      setError(
        "Digite um nome de até 64 caracteres. Use letras, números, ponto, hífen ou sublinhado.",
      );
      nameInput.current?.focus();
      return;
    }
    if (!domain) {
      setError("Selecione um domínio disponível para continuar.");
      return;
    }
    openMailbox({ username: name, domain });
  };

  const refreshInbox = useCallback(
    async (manual = false) => {
      const address = activeRef.current;
      if (!address || refreshRef.current || switchingRef.current) return;
      if (!manual && autoRefreshExpired(address.domain, activatedAtRef.current, Date.now())) {
        setRefreshExpired(true);
        setAutoRefresh(false);
        setLive(false);
        return;
      }
      if (cooldownRef.current && Date.now() < nextRefreshRef.current) {
        if (manual) notify("Aguarde alguns segundos antes de atualizar novamente.");
        return;
      }
      refreshRef.current = true;
      const request = requestRef.current;
      const started = Date.now();
      if (manual) {
        activatedAtRef.current = started;
        if (refreshExpired) setAutoRefresh(true);
        setRefreshExpired(false);
      }
      const fast = intervalSeconds() === FAST_REFRESH_SECONDS;
      // The every-second check stays quiet and asks only for what is newer than the list.
      const newest = fast && !manual ? messagesRef.current[0]?.date : undefined;
      if (manual || !fast) setRefreshing(true);
      try {
        const data = await api<{ messages: Message[] }>(
          "/api/mail",
          newest ? { ...address, since: newest } : address,
        );
        if (
          request !== requestRef.current ||
          !activeRef.current ||
          fullAddress(activeRef.current) !== fullAddress(address)
        )
          return;
        if (newest) {
          const known = new Set(messagesRef.current.map((message) => String(message.id)));
          const fresh = data.messages.filter((message) => !known.has(String(message.id)));
          if (fresh.length) {
            messagesRef.current = [...fresh, ...messagesRef.current].slice(0, MAX_LISTED_MESSAGES);
            setMessages(messagesRef.current);
          }
        } else {
          messagesRef.current = data.messages;
          setMessages(data.messages);
        }
        setError("");
        failuresRef.current = 0;
        cooldownRef.current = false;
        nextRefreshRef.current = Math.max(Date.now(), started + intervalSeconds() * 1000);
        if (manual) notify("Caixa de entrada atualizada.");
      } catch (err) {
        if (request === requestRef.current) {
          setError(
            err instanceof Error ? err.message : "Não foi possível atualizar a caixa de entrada.",
          );
          failuresRef.current += 1;
          cooldownRef.current = true;
          const delay = Math.max(
            err instanceof ApiError ? err.retryAfter : 15,
            Math.min(120, 10 * 2 ** failuresRef.current),
          );
          nextRefreshRef.current = Date.now() + delay * 1000;
          if (err instanceof ApiError && [400, 403, 404].includes(err.status))
            setAutoRefresh(false);
        }
      } finally {
        refreshRef.current = false;
        setRefreshing(false);
        setCountdown(Math.max(0, Math.ceil((nextRefreshRef.current - Date.now()) / 1000)));
      }
    },
    [notify, intervalSeconds, refreshExpired],
  );

  useEffect(() => {
    if (!active || !autoRefresh) {
      setLive(false);
      return;
    }
    if (!cooldownRef.current) nextRefreshRef.current = Date.now() + intervalSeconds() * 1000;
    const tick = () => {
      if (autoRefreshExpired(active.domain, activatedAtRef.current, Date.now())) {
        setRefreshExpired(true);
        setAutoRefresh(false);
        setLive(false);
        return;
      }
      if (document.visibilityState !== "visible" || refreshRef.current || switchingRef.current)
        return;
      setLive(!cooldownRef.current && intervalSeconds() === FAST_REFRESH_SECONDS);
      const remaining = nextRefreshRef.current - Date.now();
      setCountdown(Math.max(0, Math.ceil(remaining / 1000)));
      if (remaining <= 0) refreshInbox();
    };
    const interval = setInterval(tick, 250);
    // Coming back to the tab checks at once instead of waiting for the next turn.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (!cooldownRef.current) nextRefreshRef.current = Date.now();
      tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, autoRefresh, refreshInbox, intervalSeconds]);

  const readMessage = async (message: Message) => {
    if (!active) return;
    const request = ++detailRef.current;
    setSelected(message);
    setDetailLoading(true);
    setDetailError("");
    setHtml("");
    try {
      const data = await api<{ html: string }>("/api/mail", { ...active, id: message.id });
      if (request === detailRef.current) setHtml(sanitizeEmail(data.html));
    } catch (err) {
      if (request === detailRef.current)
        setDetailError(err instanceof Error ? err.message : "Não foi possível ler a mensagem.");
    } finally {
      if (request === detailRef.current) setDetailLoading(false);
    }
  };

  const copyAddress = async () => {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(fullAddress(active));
      setCopied(true);
      notify("Endereço copiado para a área de transferência.");
      setTimeout(() => setCopied(false), 2200);
    } catch {
      notify("Não foi possível copiar. Selecione o endereço e copie manualmente.");
    }
  };
  const updateSaved = (next: SavedAddress[]) => {
    try {
      localStorage.setItem("glimb:saved", JSON.stringify(next));
      setSaved(next);
      return true;
    } catch {
      notify("O navegador não permitiu salvar o endereço neste dispositivo.");
      return false;
    }
  };
  const toggleSaved = () => {
    if (!active) return;
    const exists = saved.some((item) => fullAddress(item) === fullAddress(active));
    if (
      updateSaved(
        exists
          ? saved.filter((item) => fullAddress(item) !== fullAddress(active))
          : [{ ...active, savedAt: Date.now() }, ...saved].slice(0, 30),
      )
    )
      notify(exists ? "Endereço removido dos salvos." : "Endereço salvo neste navegador.");
  };
  const isSaved = !!active && saved.some((item) => fullAddress(item) === fullAddress(active));
  const filtered = messages.filter((message) =>
    `${message.subject} ${message.from}`.toLowerCase().includes(query.toLowerCase()),
  );
  const navigate = (next: "inbox" | "saved") => {
    setView(next);
    setSidebar(false);
  };
  const downloadMessage = () => {
    if (!selected || !html) return;
    const url = URL.createObjectURL(
      new Blob([safeDocument(html)], { type: "text/html;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `glimb-mensagem-${String(selected.id).replace(/[^a-z0-9-]/gi, "")}.html`;
    link.click();
    URL.revokeObjectURL(url);
    notify("Mensagem exportada em HTML.");
  };
  const closeHelp = useCallback(() => setHelp(false), []);
  const closeMenu = useCallback(() => setSidebar(false), []);

  return (
    <div className="app-shell clean-shell">
      {sidebar && (
        <NavigationDrawer close={closeMenu}>
          <nav className="drawer-nav" aria-label="Navegação principal">
            <button className={view === "inbox" ? "active" : ""} onClick={() => navigate("inbox")}>
              <Inbox size={18} />
              Caixa de entrada{active && <span className="subtle-count">{messages.length}</span>}
            </button>
            <button className={view === "saved" ? "active" : ""} onClick={() => navigate("saved")}>
              <Bookmark size={18} />
              Endereços salvos
              {saved.length > 0 && <span className="subtle-count">{saved.length}</span>}
            </button>
            <button
              onClick={() => {
                setSidebar(false);
                setHelp(true);
              }}
            >
              <CircleHelp size={18} />
              Como funciona
            </button>
          </nav>
          {signedIn && (
            <div className="account-nav">
              <p className="nav-label">SUA CONTA</p>
              <nav className="nav-main" aria-label="Recursos da conta">
                <a href="/conta?tab=planos">
                  <CreditCard size={18} />
                  <span>Planos</span>
                  <ArrowUpRight size={14} />
                </a>
                <a href="/conta?tab=api">
                  <Code2 size={18} />
                  <span>API e integrações</span>
                  <ArrowUpRight size={14} />
                </a>
                <a href="/conta?tab=dominios">
                  <Globe size={18} />
                  <span>Seus domínios</span>
                  <ArrowUpRight size={14} />
                </a>
              </nav>
            </div>
          )}
          <div className="drawer-account">
            <a href={signedIn ? "/conta" : signInUrl}>
              <UserRound size={17} />
              {signedIn ? "Minha conta" : "Entrar"}
              <ArrowUpRight size={14} />
            </a>
          </div>
        </NavigationDrawer>
      )}
      <div className="main-shell">
        <header className="topbar clean-topbar">
          <a className="header-brand" href="/" aria-label="Glimb — início">
            <img className="theme-logo-dark" src="/assets/glimb-wordmark.webp" alt="" />
            <img className="theme-logo-light" src="/assets/glimb-wordmark-blue.webp" alt="" />
            <small>mail</small>
          </a>
          <div className="topbar-actions">
            <ThemeToggle />
            <a className="login-link" href={signedIn ? "/conta" : signInUrl}>
              {signedIn ? "Minha conta" : "Entrar"}
            </a>
            <button
              className="menu-toggle icon-button"
              aria-label="Abrir menu"
              aria-haspopup="dialog"
              aria-controls="glimb-menu"
              aria-expanded={sidebar}
              onClick={() => setSidebar(true)}
            >
              <ChevronLeft size={20} />
            </button>
          </div>
        </header>
        <main className="main-content clean-content">
          {view === "inbox" && (
            <section className="hero clean-hero" aria-labelledby="page-title">
              <div className="hero-copy">
                <h1 id="page-title">
                  E-mail temporário
                  <br />
                  <span>em poucos cliques.</span>
                </h1>
                <p>Crie um e-mail em segundos, e reative quando quiser</p>
              </div>
            </section>
          )}
          {view === "inbox" ? (
            <>
              <section className="address-card clean-address" aria-label="Gerador de e-mail">
                <form
                  className="generator"
                  onSubmit={(event) => {
                    event.preventDefault();
                    createMailbox();
                  }}
                >
                  <div className="address-input">
                    <AtSign size={20} />
                    <input
                      ref={nameInput}
                      aria-label="Nome do e-mail"
                      placeholder="Escolha o nome do seu e-mail"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      maxLength={64}
                      disabled={loading}
                    />
                    <span className="input-at">@</span>
                    <div className="domain-select">
                      <select
                        aria-label="Domínio do e-mail"
                        value={domain}
                        onChange={(event) => setDomain(event.target.value)}
                        disabled={domainLoading || loading || !domains.length}
                      >
                        {!domains.length && (
                          <option value="">
                            {domainLoading ? "Carregando..." : "Indisponível"}
                          </option>
                        )}
                        {domains.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={14} />
                    </div>
                  </div>
                  <button
                    className="primary-button"
                    type="submit"
                    disabled={loading || domainLoading || !domains.length}
                  >
                    {loading ? <LoaderCircle size={17} className="spin" /> : <Plus size={18} />}
                    <span>
                      {loading ? "Abrindo..." : username.trim() ? "Ativar e-mail" : "Criar e-mail"}
                    </span>
                    <ArrowUpRight size={16} />
                  </button>
                  <button
                    className="random-button"
                    type="button"
                    aria-label="Gerar e-mail aleatório"
                    title="Gerar endereço aleatório"
                    disabled={loading || domainLoading || !domains.length}
                    onClick={() => createMailbox(true)}
                  >
                    <Shuffle size={19} />
                  </button>
                </form>

                {error && (
                  <div className="error-banner" role="alert">
                    <span>{error}</span>
                    {!domains.length && !domainLoading && (
                      <button onClick={fetchDomains}>
                        Tentar novamente <RefreshCw size={13} />
                      </button>
                    )}
                    <button
                      className="icon-button"
                      aria-label="Fechar aviso"
                      onClick={() => setError("")}
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
                {active && (
                  <div className="active-address">
                    <div className="address-live">
                      <span className="live-dot" />
                      <span>ATIVO</span>
                    </div>
                    <span className="active-address-text">{fullAddress(active)}</span>
                    <div className="active-address-actions">
                      <button
                        className={`icon-button save-address ${isSaved ? "is-saved" : ""}`}
                        aria-label={isSaved ? "Remover endereço dos salvos" : "Salvar endereço"}
                        title={isSaved ? "Endereço salvo" : "Salvar endereço"}
                        onClick={toggleSaved}
                      >
                        <Star size={17} fill={isSaved ? "currentColor" : "none"} />
                      </button>
                      <button className="copy-button" onClick={copyAddress}>
                        {copied ? <Check size={15} /> : <Copy size={15} />}
                        {copied ? "Copiado!" : "Copiar e-mail"}
                      </button>
                    </div>
                  </div>
                )}
              </section>
              <div className="generator-meta">
                <button className="info-trigger" onClick={() => setHelp(true)}>
                  <CircleHelp size={14} />
                  Como funciona
                  <ChevronDown size={13} />
                </button>
              </div>
              {loading || !active ? (
                <section className="inbox-idle" aria-live="polite">
                  <span className="idle-icon">
                    {loading ? (
                      <LoaderCircle size={27} className="spin" />
                    ) : (
                      <Mail size={27} strokeWidth={1.5} />
                    )}
                  </span>
                  <h2>{loading ? "Abrindo sua caixa..." : "Sua caixa de entrada aparece aqui."}</h2>
                  <p>
                    {loading ? "Só um instante." : "Escolha um nome ou gere um endereço aleatório."}
                  </p>
                </section>
              ) : (
                <section
                  className={`inbox-card clean-inbox ${selected ? "has-selection" : ""}`}
                  aria-label="Caixa de entrada"
                >
                  <div className="inbox-header">
                    <div className="inbox-heading">
                      <Inbox size={18} />
                      <h2>Caixa de entrada</h2>
                      <span className="message-count">{messages.length}</span>
                    </div>
                    <div className="inbox-tools">
                      <button
                        className="refresh-button"
                        aria-label="Atualizar caixa de entrada"
                        title="Atualizar caixa de entrada"
                        disabled={refreshing || loading}
                        onClick={() => refreshInbox(true)}
                      >
                        <RefreshCw size={15} className={refreshing ? "spin" : ""} />
                        <span>Atualizar</span>
                      </button>
                      <button
                        className="icon-button"
                        aria-label="Opções da caixa"
                        title="Opções da caixa"
                        aria-expanded={mailboxOptions}
                        aria-controls="mailbox-options"
                        onClick={() => setMailboxOptions(!mailboxOptions)}
                      >
                        <SlidersHorizontal size={17} />
                      </button>
                    </div>
                  </div>
                  {mailboxOptions && (
                    <div className="mailbox-options" id="mailbox-options">
                      <span className={`auto-label ${autoRefresh ? "enabled" : ""}`}>
                        <i />
                        {!autoRefresh
                          ? refreshExpired
                            ? "Pausada após 30 minutos"
                            : "Atualização pausada"
                          : live
                            ? "Atualização ao vivo"
                            : `Atualizando em ${countdown}s`}
                      </span>
                      <button
                        className="icon-button"
                        title={
                          autoRefresh
                            ? "Pausar atualização automática"
                            : "Ativar atualização automática"
                        }
                        aria-label={
                          autoRefresh
                            ? "Pausar atualização automática"
                            : "Ativar atualização automática"
                        }
                        onClick={() => {
                          if (!autoRefresh) {
                            activatedAtRef.current = Date.now();
                            setRefreshExpired(false);
                          }
                          setAutoRefresh(!autoRefresh);
                        }}
                      >
                        {autoRefresh ? <Pause size={15} /> : <Play size={15} />}
                      </button>
                    </div>
                  )}
                  <div className="inbox-body">
                    <div className="message-list">
                      {(messages.length > 0 || query.length > 0) && (
                        <div className="message-search">
                          <Search size={15} />
                          <input
                            aria-label="Buscar mensagens"
                            placeholder="Buscar na caixa de entrada"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            disabled={!active}
                          />
                          <span>⌕</span>
                        </div>
                      )}
                      {loading ? (
                        <div className="list-empty">
                          <LoaderCircle size={28} className="spin" />
                          <h3>Preparando sua caixa...</h3>
                          <p>Seu próximo endereço está a caminho.</p>
                        </div>
                      ) : filtered.length ? (
                        <div className="messages">
                          {filtered.map((message) => (
                            <button
                              className={`message-item ${String(selected?.id) === String(message.id) ? "selected" : ""}`}
                              key={message.id}
                              onClick={() => readMessage(message)}
                            >
                              <span className="sender-avatar">
                                {(message.from || "?").charAt(0).toUpperCase()}
                              </span>
                              <div>
                                <span className="message-sender">
                                  {message.from || "Remetente desconhecido"}
                                </span>
                                <strong>{message.subject || "Sem assunto"}</strong>
                                <small>{message.date}</small>
                              </div>
                              <ChevronRight size={13} />
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="list-empty">
                          <span className="empty-icon">
                            <Inbox size={25} strokeWidth={1.4} />
                            <i />
                          </span>
                          <h3>{query ? "Nenhum resultado" : "Tudo tranquilo por aqui"}</h3>
                          <p>
                            {query ? (
                              "Experimente outro assunto ou remetente."
                            ) : active ? (
                              <>
                                Assim que um e-mail chegar,
                                <br />
                                ele aparece aqui.
                              </>
                            ) : (
                              <>
                                Crie um endereço acima
                                <br />
                                para começar a receber.
                              </>
                            )}
                          </p>
                          {active && !query && (
                            <span className="waiting-label">
                              <span className="live-dot" />
                              {autoRefresh
                                ? "Esperando sua próxima conexão"
                                : refreshExpired
                                  ? "Consultas pausadas após 30 minutos. Clique em Atualizar para reativar."
                                  : "Atualização automática pausada"}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {selected && (
                      <div className="message-reader">
                        <div className="reader-toolbar">
                          <button
                            className="icon-button back-to-list"
                            aria-label="Voltar para a lista de mensagens"
                            onClick={() => {
                              setSelected(null);
                              ++detailRef.current;
                            }}
                          >
                            <ArrowLeft size={18} />
                          </button>
                          <span>
                            <Mail size={14} /> MENSAGEM
                          </span>
                          <button
                            className="icon-button"
                            aria-label="Exportar mensagem em HTML"
                            title="Exportar mensagem"
                            onClick={downloadMessage}
                            disabled={!html}
                          >
                            <ArrowDownToLine size={16} />
                          </button>
                          <button
                            className="icon-button"
                            aria-label="Fechar mensagem"
                            onClick={() => {
                              setSelected(null);
                              ++detailRef.current;
                            }}
                          >
                            <X size={17} />
                          </button>
                        </div>
                        <div className="message-detail-header">
                          <h3>{selected.subject || "Sem assunto"}</h3>
                          <div className="detail-sender">
                            <span className="sender-avatar">
                              {(selected.from || "?").charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <strong>{selected.from || "Remetente desconhecido"}</strong>
                              <span>Para: {active && fullAddress(active)}</span>
                            </div>
                          </div>
                          <span className="detail-date">{selected.date}</span>
                        </div>
                        {detailLoading ? (
                          <div className="reader-placeholder">
                            <LoaderCircle className="spin" size={28} />
                            <p>Carregando mensagem...</p>
                          </div>
                        ) : detailError ? (
                          <div className="reader-placeholder">
                            <p role="alert">{detailError}</p>
                            <button
                              className="secondary-button"
                              onClick={() => readMessage(selected)}
                            >
                              Tentar novamente
                            </button>
                          </div>
                        ) : (
                          <iframe
                            className="email-frame"
                            title="Conteúdo da mensagem"
                            sandbox=""
                            referrerPolicy="no-referrer"
                            srcDoc={safeDocument(html)}
                          />
                        )}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </>
          ) : (
            <section className="saved-panel">
              <div className="saved-heading">
                <div>
                  <span className="section-kicker">SEUS ATALHOS</span>
                  <h2>Endereços salvos</h2>
                  <p>Volte às suas conexões em um clique. Salvos apenas neste navegador.</p>
                </div>
                <Bookmark size={24} />
              </div>
              {saved.length ? (
                <div className="saved-list">
                  {saved.map((item) => (
                    <div className="saved-item" key={fullAddress(item)}>
                      <span className="saved-icon">
                        <AtSign size={20} />
                      </span>
                      <div>
                        <strong>{fullAddress(item)}</strong>
                        <small>Salvo em {new Date(item.savedAt).toLocaleDateString("pt-BR")}</small>
                      </div>
                      <button
                        className="secondary-button"
                        onClick={() => openMailbox(item)}
                        disabled={loading}
                      >
                        Abrir caixa <ArrowUpRight size={14} />
                      </button>
                      <button
                        className="icon-button"
                        aria-label={`Remover ${fullAddress(item)} dos salvos`}
                        onClick={() =>
                          updateSaved(
                            saved.filter((address) => fullAddress(address) !== fullAddress(item)),
                          )
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="saved-empty">
                  <Bookmark size={34} strokeWidth={1.3} />
                  <h3>Boas conexões merecem um atalho.</h3>
                  <p>Crie um endereço e clique na estrela para salvá-lo aqui.</p>
                  <button className="primary-button" onClick={() => navigate("inbox")}>
                    Criar meu primeiro endereço <ArrowRight size={16} />
                  </button>
                </div>
              )}
              <p className="saved-disclaimer">
                <ShieldCheck size={14} /> Salvar um endereço não reserva a caixa nem impede o acesso
                de terceiros.
              </p>
              {error && (
                <div className="error-banner" role="alert">
                  {error}
                </div>
              )}
            </section>
          )}
          <footer className="page-footer clean-footer">
            <span>Glimb</span>
            <button onClick={() => setHelp(true)}>Privacidade e uso</button>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <span>
            <Check size={16} />
          </span>
          {toast}
          <button
            className="icon-button"
            aria-label="Fechar notificação"
            onClick={() => setToast("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {help && (
        <div
          className="modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setHelp(false);
          }}
        >
          <HelpDialog close={closeHelp} />
        </div>
      )}
    </div>
  );
}

function NavigationDrawer({ close, children }: { close: () => void; children: ReactNode }) {
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
      if (event.key !== "Tab") return;
      const elements = drawerRef.current?.querySelectorAll<HTMLElement>("button, a[href]");
      if (!elements?.length) return;
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [close]);
  return (
    <>
      <button className="drawer-backdrop" tabIndex={-1} aria-label="Fechar menu" onClick={close} />
      <section
        ref={drawerRef}
        className="clean-drawer"
        id="glimb-menu"
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-title"
      >
        <div className="drawer-header">
          <h2 id="menu-title">Menu</h2>
          <button ref={closeRef} className="icon-button" aria-label="Fechar menu" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </>
  );
}

function HelpDialog({ close }: { close: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "Tab") {
        const elements = document.querySelectorAll<HTMLElement>(
          ".help-dialog button, .help-dialog a",
        );
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", keydown);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", keydown);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [close]);
  return (
    <section className="help-dialog" role="dialog" aria-modal="true" aria-labelledby="help-title">
      <div className="dialog-top">
        <span className="dialog-icon">
          <Send size={22} />
        </span>
        <button ref={closeRef} className="icon-button" aria-label="Fechar guia" onClick={close}>
          <X size={21} />
        </button>
      </div>
      <span className="section-kicker">POUCOS CLIQUES. VÁRIAS CONEXÕES.</span>
      <h2 id="help-title">Seu guia rápido da Glimb Mail.</h2>
      <p className="dialog-intro">
        Um endereço temporário para receber e-mails sem usar a sua caixa pessoal.
      </p>
      <div className="guide-step">
        <span>01</span>
        <div>
          <h3>Crie seu endereço</h3>
          <p>Escolha um nome e um domínio disponível ou use o botão de geração aleatória.</p>
        </div>
      </div>
      <div className="guide-step">
        <span>02</span>
        <div>
          <h3>Copie e use onde precisar</h3>
          <p>
            Receba mensagens no endereço criado. Endereços @glimbmail.app são verificados a cada
            segundo nos primeiros 15 minutos e a cada 10 segundos até completar 30 minutos.
            Depois, as consultas automáticas param; clique em Atualizar para reativar.
            Os demais domínios continuam a cada 10 segundos, enquanto esta página estiver visível.
          </p>
        </div>
      </div>
      <div className="guide-step">
        <span>03</span>
        <div>
          <h3>Receba e siga em frente</h3>
          <p>
            Abra a mensagem para ler seu conteúdo. Use a estrela para salvar o endereço neste
            navegador.
          </p>
        </div>
      </div>
      <div className="privacy-note">
        <ShieldCheck size={19} />
        <div>
          <strong>Sobre a privacidade da sua caixa</strong>
          <p>
            As caixas são públicas: quem souber o endereço poderá ler as mensagens. Prefira um nome
            aleatório e use para testes e cadastros sem informações sensíveis. Não use para
            recuperar contas importantes.
          </p>
        </div>
      </div>
      <button className="primary-button dialog-confirm" onClick={close}>
        Tudo pronto. Vamos conectar. <ArrowRight size={16} />
      </button>
    </section>
  );
}

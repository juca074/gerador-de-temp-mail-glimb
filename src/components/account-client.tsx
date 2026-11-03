"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  getAccount,
  addDomain,
  updateDomain,
  verifyDomainOwnership,
  removeDomain,
  revokeKey,
} from "@/lib/account.functions";
import { createApiKey } from "@/lib/keys.functions";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronRight,
  CircleAlert,
  Code2,
  Copy,
  Globe2,
  Inbox,
  KeyRound,
  LockKeyhole,
  Layers3,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { FREE_PLAN, type AccountData, type AccountDomain } from "@/lib/account-types";
import { normalizeRootDomain } from "@/lib/domain-policy";

export type AccountTab = "visao-geral" | "planos" | "api" | "dominios" | "documentacao";
type User = { displayName: string; email: string };
type ConfirmAction = { kind: "key" | "domain"; id: string; name: string };
const tabs: { id: AccountTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "visao-geral", label: "Visão geral", icon: LayoutDashboard },
  { id: "planos", label: "Planos", icon: Layers3 },
  { id: "api", label: "Chaves de API", icon: KeyRound },
  { id: "dominios", label: "Domínios próprios", icon: Globe2 },
  { id: "documentacao", label: "Documentação", icon: BookOpen },
];
const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Ainda não utilizada";
const friendlyName = (user: User) =>
  user.displayName.includes("@")
    ? (user.displayName.split("@")[0] ?? user.displayName)
    : (user.displayName.split(" ")[0] ?? user.displayName);
const number = (value: number) => value.toLocaleString("pt-BR");

export default function AccountClient({
  user,
  initialTab,
  onSignOut,
}: {
  user: User;
  initialTab: AccountTab;
  onSignOut: () => Promise<void>;
}) {
  const getAccountFn = useServerFn(getAccount);
  const createKeyFn = useServerFn(createApiKey);
  const addDomainFn = useServerFn(addDomain);
  const updateDomainFn = useServerFn(updateDomain);
  const verifyDomainFn = useServerFn(verifyDomainOwnership);
  const removeDomainFn = useServerFn(removeDomain);
  const revokeKeyFn = useServerFn(revokeKey);
  const [tab, setTab] = useState<AccountTab>(initialTab);
  const [data, setData] = useState<AccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [keyName, setKeyName] = useState("");
  const [domainName, setDomainName] = useState("");
  const [domainVisibility, setDomainVisibility] = useState<AccountDomain["visibility"]>("private");
  const [newKey, setNewKey] = useState("");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [menu, setMenu] = useState(false);
  const [origin, setOrigin] = useState("");
  const [showPlanNotice, setShowPlanNotice] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getAccountFn();
      setData(next);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar sua conta.");
    } finally {
      setLoading(false);
    }
  }, [getAccountFn]);
  useEffect(() => {
    load();
    setOrigin(window.location.origin);
  }, [load]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  const changeTab = (next: AccountTab) => {
    setTab(next);
    setMenu(false);
    setError("");
    window.history.replaceState(null, "", next === "visao-geral" ? "/conta" : `/conta?tab=${next}`);
  };
  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${label} copiado.`);
    } catch {
      setError("O navegador não permitiu copiar. Selecione o texto e copie manualmente.");
    }
  };
  const createKey = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy("create-key");
    setError("");
    try {
      const result = await createKeyFn({ data: { name: keyName.trim() } });
      setNewKey(result.secret);
      setKeyName("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a chave.");
    } finally {
      setBusy("");
    }
  };
  const createDomain = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const hostname = normalizeRootDomain(domainName);
    if (!hostname) {
      setError(
        "Informe um domínio raiz, como suaempresa.com ou empresa.com.br. Subdomínios, links e endereços IP não são aceitos.",
      );
      return;
    }
    setBusy("create-domain");
    try {
      const result = await addDomainFn({ data: { hostname, visibility: domainVisibility } });
      setDomainName("");
      setDomainVisibility("private");
      setData((current) =>
        current ? { ...current, domains: [result.item, ...current.domains] } : current,
      );
      setNotice("Domínio cadastrado. Adicione o registro TXT para verificar a propriedade.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível cadastrar o domínio.");
    } finally {
      setBusy("");
    }
  };
  const verifyDomain = async (domain: AccountDomain) => {
    setBusy(`verify-${domain.id}`);
    setError("");
    try {
      const result = await verifyDomainFn({ data: { id: domain.id } });
      setData((current) =>
        current
          ? {
              ...current,
              domains: current.domains.map((item) => (item.id === domain.id ? result.item : item)),
            }
          : current,
      );
      setNotice(result.message || "Propriedade do domínio verificada.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível verificar o domínio.");
    } finally {
      setBusy("");
    }
  };
  const updateDomainVisibility = async (
    domain: AccountDomain,
    visibility: AccountDomain["visibility"],
  ) => {
    if (visibility === domain.visibility) return;
    setBusy(`visibility-${domain.id}`);
    setError("");
    try {
      const result = await updateDomainFn({ data: { id: domain.id, visibility } });
      setData((current) =>
        current
          ? {
              ...current,
              domains: current.domains.map((item) => (item.id === domain.id ? result.item : item)),
            }
          : current,
      );
      setNotice(`Domínio definido como ${visibility === "private" ? "privado" : "público"}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Não foi possível alterar o acesso do domínio.",
      );
    } finally {
      setBusy("");
    }
  };
  const removeItem = async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setBusy(`remove-${action.id}`);
    setError("");
    try {
      if (action.kind === "key") await revokeKeyFn({ data: { id: action.id } });
      else await removeDomainFn({ data: { id: action.id } });
      await load();
      setConfirmAction(null);
      setNotice(
        action.kind === "key" ? "Chave de API revogada." : "Domínio removido da sua conta.",
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível concluir a ação.");
      setConfirmAction(null);
    } finally {
      setBusy("");
    }
  };
  const plan = data?.plan || FREE_PLAN;
  const activeKeys = data?.keys.filter((key) => !key.revokedAt) || [];
  const used = data?.usage.requests || 0;
  const quotaPercent = Math.min(100, (used / plan.monthlyRequests) * 100);
  const month = data?.usage.period
    ? new Date(`${data.usage.period}-15T12:00:00Z`).toLocaleDateString("pt-BR", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "mês atual";
  const selectedTab = tabs.find((item) => item.id === tab)!;

  return (
    <div className="account-root">
      {menu && (
        <button
          className="account-menu-scrim"
          aria-label="Fechar menu da conta"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={`account-sidebar ${menu ? "is-open" : ""}`}>
        <a className="account-brand" href="/" aria-label="Glimb Mail — caixa pública">
          <img className="theme-logo-dark" src="/assets/glimb-mark.webp" alt="" />
          <img className="theme-logo-light" src="/assets/glimb-mark-blue.webp" alt="" />
          <strong>
            Glimb<span>mail</span>
          </strong>
        </a>
        <a className="account-public-link" href="/">
          <Inbox size={17} /> Caixa de entrada pública <ArrowUpRight size={14} />
        </a>
        <p className="account-nav-caption">MINHA CONTA</p>
        <nav className="account-nav" aria-label="Navegação da conta">
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={tab === item.id ? "active" : ""}
                onClick={() => changeTab(item.id)}
                aria-current={tab === item.id ? "page" : undefined}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {tab === item.id && <ChevronRight size={14} />}
              </button>
            );
          })}
        </nav>
        <div className="account-sidebar-promo">
          <span>
            <Sparkles size={20} />
          </span>
          <strong>Um passo além da caixa.</strong>
          <p>Conecte a Glimb aos seus fluxos e prepare seus próprios domínios.</p>
          <button onClick={() => changeTab("planos")}>
            Conhecer os planos <ArrowUpRight size={14} />
          </button>
        </div>
        <div className="account-sidebar-user">
          <span className="account-avatar">{friendlyName(user).charAt(0).toUpperCase()}</span>
          <div>
            <strong>{user.displayName}</strong>
            <small>{user.email}</small>
          </div>
          <button
            className="account-icon-button"
            onClick={() => {
              void onSignOut().catch(() => setError("Não foi possível sair. Tente novamente."));
            }}
            aria-label="Sair da conta"
            title="Sair da conta"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <div className="account-main-shell">
        <header className="account-topbar">
          <div>
            <button
              className="account-icon-button account-mobile-menu"
              aria-label="Abrir menu da conta"
              onClick={() => setMenu(true)}
            >
              <Menu size={21} />
            </button>
            <span>Minha conta</span>
            <ChevronRight size={13} />
            <strong>{selectedTab.label}</strong>
          </div>
          <div className="theme-header-actions">
            <ThemeToggle />
            <a href="/">
              Voltar à caixa pública <ArrowUpRight size={14} />
            </a>
          </div>
        </header>
        <main className="account-main">
          <div className="account-page-heading">
            <div>
              <span className="account-eyebrow">SEU ESPAÇO DE CONEXÕES</span>
              <h1>{tab === "visao-geral" ? `Olá, ${friendlyName(user)}.` : selectedTab.label}</h1>
              <p>
                {tab === "visao-geral"
                  ? "Suas integrações, seus domínios e seu próximo passo. Tudo em um lugar."
                  : tab === "planos"
                    ? "Comece com o Free e acompanhe as próximas possibilidades para sua operação."
                    : tab === "api"
                      ? "Conecte seus sistemas com chaves individuais e controle de uso."
                      : tab === "dominios"
                        ? "Prepare endereços temporários com a identidade da sua operação."
                        : "Da primeira chamada à sua integração. Veja como usar a API da Glimb."}
              </p>
            </div>
            <span className="account-plan-pill">
              <span /> Plano {plan.name}
            </span>
          </div>
          {error && (
            <div className="account-alert account-alert-error" role="alert">
              <CircleAlert size={17} />
              <span>{error}</span>
              <button
                className="account-icon-button"
                aria-label="Fechar aviso"
                onClick={() => setError("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {loading && !data ? (
            <div className="account-loading">
              <LoaderCircle className="account-spin" size={25} />
              <span>Organizando sua conta...</span>
            </div>
          ) : !data ? (
            <div className="account-empty">
              <CircleAlert size={29} />
              <h2>Vamos tentar novamente?</h2>
              <p>Não foi possível carregar os dados da sua conta.</p>
              <button className="account-button account-button-secondary" onClick={load}>
                <RefreshCw size={15} /> Recarregar conta
              </button>
            </div>
          ) : (
            <>
              {tab === "visao-geral" && (
                <>
                  <div className="account-stat-grid">
                    <section className="account-stat">
                      <span className="account-stat-icon">
                        <Layers3 size={19} />
                      </span>
                      <span>SEU PLANO</span>
                      <strong>
                        {plan.name}
                        <small>para começar</small>
                      </strong>
                      <button onClick={() => changeTab("planos")}>
                        Explorar planos <ArrowUpRight size={13} />
                      </button>
                    </section>
                    <section className="account-stat">
                      <span className="account-stat-icon">
                        <Activity size={19} />
                      </span>
                      <span>CHAMADAS DE API NESTE MÊS</span>
                      <strong>
                        {number(used)}
                        <small>/ {number(plan.monthlyRequests)}</small>
                      </strong>
                      <div
                        className="account-meter"
                        role="progressbar"
                        aria-label="Uso mensal da API"
                        aria-valuenow={used}
                        aria-valuemin={0}
                        aria-valuemax={plan.monthlyRequests}
                      >
                        <i style={{ width: `${quotaPercent}%` }} />
                      </div>
                    </section>
                    <section className="account-stat">
                      <span className="account-stat-icon">
                        <Globe2 size={19} />
                      </span>
                      <span>DOMÍNIOS CADASTRADOS</span>
                      <strong>
                        {data?.domains.length || 0}
                        <small>/ {plan.maxDomains} no plano</small>
                      </strong>
                      <button onClick={() => changeTab("dominios")}>
                        Gerenciar domínios <ArrowUpRight size={13} />
                      </button>
                    </section>
                  </div>
                  <section className="account-section account-start-section">
                    <div className="account-section-heading">
                      <div>
                        <span className="account-eyebrow">PRÓXIMAS CONEXÕES</span>
                        <h2>Do primeiro teste à sua operação.</h2>
                        <p>Escolha por onde você quer começar.</p>
                      </div>
                      <span className="account-line-icon">
                        <ArrowUpRight size={21} />
                      </span>
                    </div>
                    <div className="account-shortcut-grid">
                      <button onClick={() => changeTab("api")}>
                        <span>
                          <KeyRound size={22} />
                        </span>
                        <h3>Crie sua chave de API</h3>
                        <p>Consulte os domínios e leia mensagens a partir dos seus sistemas.</p>
                        <strong>
                          {activeKeys.length
                            ? `${activeKeys.length} chave${activeKeys.length > 1 ? "s" : ""} ativa${activeKeys.length > 1 ? "s" : ""}`
                            : "Criar minha primeira chave"}
                          <ArrowRight size={14} />
                        </strong>
                      </button>
                      <button onClick={() => changeTab("dominios")}>
                        <span>
                          <Globe2 size={22} />
                        </span>
                        <h3>Adicione um domínio</h3>
                        <p>Verifique que o domínio é seu e prepare a integração de recebimento.</p>
                        <strong>
                          Configurar domínio <ArrowRight size={14} />
                        </strong>
                      </button>
                      <button onClick={() => changeTab("documentacao")}>
                        <span>
                          <Code2 size={22} />
                        </span>
                        <h3>Faça sua primeira chamada</h3>
                        <p>Exemplos simples com autenticação Bearer e respostas em JSON.</p>
                        <strong>
                          Ver documentação <ArrowRight size={14} />
                        </strong>
                      </button>
                    </div>
                  </section>
                  <section className="account-usage-line">
                    <div>
                      <span>
                        <Activity size={19} />
                      </span>
                      <section>
                        <h2>Seu consumo em {month}</h2>
                        <p>
                          O limite de chamadas é compartilhado entre todas as chaves da sua conta.
                        </p>
                      </section>
                    </div>
                    <strong>
                      {number(Math.max(0, plan.monthlyRequests - used))}{" "}
                      <small>chamadas disponíveis</small>
                    </strong>
                  </section>
                </>
              )}
              {tab === "planos" && (
                <>
                  <div className="account-plan-grid">
                    <section className="account-plan-card current">
                      <div className="account-plan-card-top">
                        <span className="account-plan-symbol">
                          <Layers3 size={21} />
                        </span>
                        <span className="account-current-plan">Seu plano atual</span>
                      </div>
                      <h2>Free</h2>
                      <p>O essencial para testar suas primeiras conexões.</p>
                      <strong className="account-plan-price">
                        R$ 0<span>para começar</span>
                      </strong>
                      <div className="account-plan-divider" />
                      <ul>
                        <li>
                          <Check size={15} /> E-mail temporário público
                        </li>
                        <li>
                          <Check size={15} /> {number(plan.monthlyRequests)} chamadas de API por mês
                        </li>
                        <li>
                          <Check size={15} /> Até {plan.maxKeys} chaves de API
                        </li>
                        <li>
                          <Check size={15} /> Cadastro e verificação de {plan.maxDomains} domínio
                        </li>
                      </ul>
                      <button className="account-button account-button-current" disabled>
                        <Check size={15} /> Plano em uso
                      </button>
                    </section>
                    <section className="account-plan-card">
                      <div className="account-plan-card-top">
                        <span className="account-plan-symbol">
                          <Code2 size={21} />
                        </span>
                        <span className="account-coming-tag">Em preparação</span>
                      </div>
                      <h2>Pro</h2>
                      <p>Uma proposta para integrações com mais volume.</p>
                      <strong className="account-plan-price account-plan-price-text">
                        Sob consulta<span>contratação ainda não disponível</span>
                      </strong>
                      <div className="account-plan-divider" />
                      <ul>
                        <li>
                          <Check size={15} /> Limites de API personalizados
                        </li>
                        <li>
                          <Check size={15} /> Planejamento de domínios adicionais
                        </li>
                        <li>
                          <Check size={15} /> Integração de recebimento própria
                        </li>
                        <li>
                          <Check size={15} /> Configuração conforme a operação
                        </li>
                      </ul>
                      <button
                        className="account-button account-button-secondary"
                        onClick={() => setShowPlanNotice(true)}
                      >
                        Ver disponibilidade <ArrowUpRight size={15} />
                      </button>
                    </section>
                    <section className="account-plan-card">
                      <div className="account-plan-card-top">
                        <span className="account-plan-symbol">
                          <Globe2 size={21} />
                        </span>
                        <span className="account-coming-tag">Em preparação</span>
                      </div>
                      <h2>Business</h2>
                      <p>Uma estrutura pensada para a sua operação.</p>
                      <strong className="account-plan-price account-plan-price-text">
                        Sob consulta<span>contratação ainda não disponível</span>
                      </strong>
                      <div className="account-plan-divider" />
                      <ul>
                        <li>
                          <Check size={15} /> Escopo e volumes sob definição
                        </li>
                        <li>
                          <Check size={15} /> Múltiplos domínios sob configuração
                        </li>
                        <li>
                          <Check size={15} /> Planejamento de infraestrutura
                        </li>
                        <li>
                          <Check size={15} /> Integrações conforme necessidade
                        </li>
                      </ul>
                      <button
                        className="account-button account-button-secondary"
                        onClick={() => setShowPlanNotice(true)}
                      >
                        Ver disponibilidade <ArrowUpRight size={15} />
                      </button>
                    </section>
                  </div>
                  {showPlanNotice && (
                    <div className="account-alert account-alert-info" role="status">
                      <CircleAlert size={18} />
                      <span>
                        Os planos pagos estão em preparação. Preços, condições e contratação serão
                        disponibilizados aqui após a configuração do serviço de pagamento. Seu plano
                        Free permanece ativo.
                      </span>
                      <button
                        className="account-icon-button"
                        aria-label="Fechar disponibilidade"
                        onClick={() => setShowPlanNotice(false)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  )}
                  <div className="account-note">
                    <ShieldCheck size={16} />
                    <p>
                      Adicionar e verificar um domínio confirma sua propriedade. O recebimento de
                      mensagens próprias precisa de uma integração de e-mail e dos registros DNS
                      correspondentes.
                    </p>
                  </div>
                </>
              )}
              {tab === "api" && (
                <>
                  <section className="account-section">
                    <div className="account-section-heading">
                      <div>
                        <span className="account-eyebrow">ACESSO À SUA INTEGRAÇÃO</span>
                        <h2>Chaves de API</h2>
                        <p>
                          Use uma chave para cada sistema. Você pode manter até {plan.maxKeys}{" "}
                          chaves ativas.
                        </p>
                      </div>
                      <span className="account-counter">
                        {activeKeys.length} / {plan.maxKeys}
                      </span>
                    </div>
                    <form className="account-create-form" onSubmit={createKey}>
                      <label htmlFor="api-key-name">
                        Nome da chave
                        <input
                          id="api-key-name"
                          placeholder="Ex.: Integração da operação"
                          value={keyName}
                          onChange={(event) => setKeyName(event.target.value)}
                          maxLength={50}
                          required
                          disabled={!!busy || activeKeys.length >= plan.maxKeys}
                        />
                      </label>
                      <button
                        className="account-button account-button-primary"
                        disabled={!!busy || activeKeys.length >= plan.maxKeys}
                      >
                        {busy === "create-key" ? (
                          <LoaderCircle size={16} className="account-spin" />
                        ) : (
                          <Plus size={16} />
                        )}{" "}
                        Criar chave
                      </button>
                    </form>
                    {activeKeys.length >= plan.maxKeys && (
                      <p className="account-field-note">
                        Você atingiu o limite de chaves ativas. Revogue uma chave para criar outra.
                      </p>
                    )}
                    <div className="account-key-list">
                      {data?.keys.length ? (
                        data.keys.map((key) => (
                          <div
                            className={`account-key-row ${key.revokedAt ? "revoked" : ""}`}
                            key={key.id}
                          >
                            <span className="account-row-icon">
                              <KeyRound size={18} />
                            </span>
                            <div className="account-key-info">
                              <strong>
                                {key.name}
                                <span
                                  className={`account-status ${key.revokedAt ? "neutral" : "success"}`}
                                >
                                  {key.revokedAt ? "Revogada" : "Ativa"}
                                </span>
                              </strong>
                              <code>{key.prefix}••••••••••••</code>
                              <small>
                                Criada em {formatDate(key.createdAt)}
                                <span>·</span>
                                {key.lastUsedAt
                                  ? `Último uso: ${formatDate(key.lastUsedAt)}`
                                  : "Ainda não utilizada"}
                              </small>
                            </div>
                            {!key.revokedAt && (
                              <button
                                className="account-icon-button account-destructive-button"
                                aria-label={`Revogar chave ${key.name}`}
                                title="Revogar chave"
                                onClick={() =>
                                  setConfirmAction({ kind: "key", id: key.id, name: key.name })
                                }
                                disabled={!!busy}
                              >
                                <Trash2 size={17} />
                              </button>
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="account-empty compact">
                          <KeyRound size={29} />
                          <h3>Sua primeira integração começa aqui.</h3>
                          <p>Crie uma chave para começar a consultar a API da Glimb.</p>
                        </div>
                      )}
                    </div>
                  </section>
                  <div className="account-note">
                    <ShieldCheck size={17} />
                    <p>
                      A chave completa aparece uma única vez. Guarde-a no servidor da sua aplicação
                      e nunca inclua o segredo em páginas públicas ou aplicativos no navegador.
                    </p>
                  </div>
                  <section className="account-section account-api-summary">
                    <div>
                      <Code2 size={21} />
                      <h2>Pronto para fazer sua primeira chamada?</h2>
                      <p>Veja os endpoints, a autenticação e exemplos em cURL.</p>
                    </div>
                    <button
                      className="account-button account-button-secondary"
                      onClick={() => changeTab("documentacao")}
                    >
                      Abrir documentação <ArrowUpRight size={14} />
                    </button>
                  </section>
                </>
              )}
              {tab === "dominios" && (
                <>
                  <section className="account-section">
                    <div className="account-section-heading">
                      <div>
                        <span className="account-eyebrow">SUA MARCA EM CADA ENDEREÇO</span>
                        <h2>Adicione seu domínio</h2>
                        <p>Comece confirmando que você controla o DNS do domínio.</p>
                      </div>
                      <span className="account-counter">
                        {data?.domains.length || 0} / {plan.maxDomains}
                      </span>
                    </div>
                    <form className="account-domain-create" onSubmit={createDomain}>
                      <div className="account-create-form">
                        <label htmlFor="own-domain">
                          Domínio raiz
                          <input
                            id="own-domain"
                            placeholder="suaempresa.com"
                            value={domainName}
                            onChange={(event) => setDomainName(event.target.value)}
                            maxLength={253}
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            aria-describedby="own-domain-help"
                            required
                            disabled={!!busy || (data?.domains.length || 0) >= plan.maxDomains}
                          />
                        </label>
                      </div>
                      <p className="account-field-note" id="own-domain-help">
                        Aceitamos apenas domínios raiz, como suaempresa.com ou empresa.com.br.
                        Subdomínios como mail.suaempresa.com não são aceitos.
                      </p>
                      <DomainVisibilityOptions
                        name="new-domain-visibility"
                        value={domainVisibility}
                        onChange={setDomainVisibility}
                        disabled={!!busy || (data?.domains.length || 0) >= plan.maxDomains}
                      />
                      <button
                        className="account-button account-button-primary"
                        disabled={!!busy || (data?.domains.length || 0) >= plan.maxDomains}
                      >
                        {busy === "create-domain" ? (
                          <LoaderCircle size={16} className="account-spin" />
                        ) : (
                          <Plus size={16} />
                        )}{" "}
                        Adicionar domínio
                      </button>
                    </form>
                    <p className="account-field-note">
                      Você precisará adicionar um registro TXT no painel de DNS para confirmar a
                      propriedade.
                    </p>
                  </section>
                  {data?.domains.length ? (
                    <div className="account-domain-list">
                      {data.domains.map((domain) => (
                        <section className="account-section account-domain-card" key={domain.id}>
                          <div className="account-domain-heading">
                            <span className="account-row-icon">
                              <Globe2 size={20} />
                            </span>
                            <div>
                              <h3>{domain.hostname}</h3>
                              <span
                                className={`account-status ${domain.status === "verified" ? "success" : "pending"}`}
                              >
                                {domain.status === "verified" ? (
                                  <>
                                    <ShieldCheck size={12} /> Propriedade verificada
                                  </>
                                ) : (
                                  <>
                                    <CircleAlert size={12} /> Aguardando verificação
                                  </>
                                )}
                              </span>
                            </div>
                            <button
                              className="account-icon-button account-destructive-button"
                              aria-label={`Remover domínio ${domain.hostname}`}
                              onClick={() =>
                                setConfirmAction({
                                  kind: "domain",
                                  id: domain.id,
                                  name: domain.hostname,
                                })
                              }
                              disabled={!!busy}
                            >
                              <Trash2 size={17} />
                            </button>
                          </div>
                          <DomainVisibilityOptions
                            name={`domain-visibility-${domain.id}`}
                            value={domain.visibility}
                            onChange={(visibility) => updateDomainVisibility(domain, visibility)}
                            disabled={!!busy}
                            saving={busy === `visibility-${domain.id}`}
                          />
                          {domain.status === "verified" ? (
                            <div className="account-domain-receiving">
                              <span>
                                <Check size={19} />
                              </span>
                              <div>
                                <strong>Domínio verificado. Próximo passo: recebimento.</strong>
                                <p>
                                  A propriedade foi confirmada em {formatDate(domain.verifiedAt)}. O
                                  recebimento ainda está pendente da configuração de um provedor de
                                  e-mail e dos registros MX. O domínio ficará disponível conforme o
                                  acesso escolhido após essa configuração.
                                </p>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="account-domain-instruction">
                                No provedor de DNS de <strong>{domain.hostname}</strong>, adicione o
                                registro abaixo. Depois, clique em verificar.
                              </p>
                              <div className="account-dns-table">
                                <div>
                                  <span>TIPO</span>
                                  <strong>TXT</strong>
                                </div>
                                <div>
                                  <span>NOME / HOST</span>
                                  <div>
                                    <code>_glimb.{domain.hostname}</code>
                                    <button
                                      className="account-icon-button"
                                      aria-label={`Copiar host DNS de ${domain.hostname}`}
                                      onClick={() => copy(`_glimb.${domain.hostname}`, "Host DNS")}
                                    >
                                      <Copy size={14} />
                                    </button>
                                  </div>
                                </div>
                                <div>
                                  <span>VALOR</span>
                                  <div>
                                    <code>{domain.token}</code>
                                    <button
                                      className="account-icon-button"
                                      aria-label={`Copiar valor TXT de ${domain.hostname}`}
                                      onClick={() => copy(domain.token, "Valor TXT")}
                                    >
                                      <Copy size={14} />
                                    </button>
                                  </div>
                                </div>
                                <div>
                                  <span>TTL</span>
                                  <strong>Automático</strong>
                                </div>
                              </div>
                              <div className="account-domain-verify">
                                <p>
                                  A propagação do DNS pode levar alguns minutos. A verificação
                                  confirma apenas a propriedade.
                                </p>
                                <button
                                  className="account-button account-button-secondary"
                                  onClick={() => verifyDomain(domain)}
                                  disabled={!!busy}
                                >
                                  {busy === `verify-${domain.id}` ? (
                                    <LoaderCircle className="account-spin" size={15} />
                                  ) : (
                                    <RefreshCw size={15} />
                                  )}{" "}
                                  Verificar domínio
                                </button>
                              </div>
                            </>
                          )}
                        </section>
                      ))}
                    </div>
                  ) : (
                    <div className="account-empty account-domain-empty">
                      <Globe2 size={31} />
                      <h3>Um domínio seu abre novas possibilidades.</h3>
                      <p>Adicione seu domínio acima para iniciar a verificação de propriedade.</p>
                    </div>
                  )}
                  <div className="account-note">
                    <CircleAlert size={17} />
                    <p>
                      A verificação TXT não ativa o recebimento de e-mails. Essa etapa será
                      concluída quando a integração do provedor e os registros de recebimento
                      estiverem configurados.
                    </p>
                  </div>
                </>
              )}
              {tab === "documentacao" && (
                <ApiDocumentation origin={origin} copy={copy} openKeys={() => changeTab("api")} />
              )}
            </>
          )}
          <footer className="account-page-footer">
            <span>Glimb Mail / Mais conexão. Menos ruído.</span>
            <a href="/">
              Abrir caixa pública <ArrowUpRight size={12} />
            </a>
          </footer>
        </main>
      </div>
      {notice && (
        <div className="account-toast" role="status">
          <Check size={16} />
          <span>{notice}</span>
          <button
            className="account-icon-button"
            aria-label="Fechar notificação"
            onClick={() => setNotice("")}
          >
            <X size={15} />
          </button>
        </div>
      )}
      {newKey && (
        <AccountModal title="Sua chave está pronta." close={() => setNewKey("")}>
          <span className="account-modal-symbol">
            <KeyRound size={23} />
          </span>
          <p className="account-modal-intro">
            Copie e guarde a chave agora. Por segurança, ela não poderá ser exibida novamente.
          </p>
          <div className="account-secret">
            <code>{newKey}</code>
            <button
              className="account-icon-button"
              aria-label="Copiar nova chave de API"
              onClick={() => copy(newKey, "Chave de API")}
            >
              <Copy size={17} />
            </button>
          </div>
          <div className="account-note">
            <ShieldCheck size={17} />
            <p>
              Use a chave apenas no servidor. Quem tiver este segredo poderá consumir a sua cota de
              API.
            </p>
          </div>
          <button
            className="account-button account-button-primary account-full-width"
            onClick={() => setNewKey("")}
          >
            Já guardei a minha chave <Check size={16} />
          </button>
        </AccountModal>
      )}
      {confirmAction && (
        <AccountModal
          title={confirmAction.kind === "key" ? "Revogar esta chave?" : "Remover este domínio?"}
          close={() => !busy && setConfirmAction(null)}
        >
          <p className="account-modal-intro">
            {confirmAction.kind === "key" ? (
              <>
                A chave <strong>{confirmAction.name}</strong> deixará de funcionar. Atualize as
                integrações que a utilizam antes de continuar.
              </>
            ) : (
              <>
                O domínio <strong>{confirmAction.name}</strong> será removido da sua conta. Para
                adicioná-lo novamente, você precisará verificar a propriedade outra vez.
              </>
            )}
          </p>
          <div className="account-confirm-buttons">
            <button
              className="account-button account-button-secondary"
              onClick={() => setConfirmAction(null)}
              disabled={!!busy}
            >
              Cancelar
            </button>
            <button
              className="account-button account-button-danger"
              onClick={removeItem}
              disabled={!!busy}
            >
              {busy ? <LoaderCircle size={16} className="account-spin" /> : <Trash2 size={16} />}
              {confirmAction.kind === "key" ? "Revogar chave" : "Remover domínio"}
            </button>
          </div>
        </AccountModal>
      )}
    </div>
  );
}

function DomainVisibilityOptions({
  name,
  value,
  onChange,
  disabled,
  saving = false,
}: {
  name: string;
  value: AccountDomain["visibility"];
  onChange: (value: AccountDomain["visibility"]) => void;
  disabled: boolean;
  saving?: boolean;
}) {
  const helpId = `${name}-help`;
  return (
    <fieldset className="account-domain-access" disabled={disabled} aria-describedby={helpId}>
      <legend>
        Quem poderá usar este domínio?{" "}
        {saving && <LoaderCircle size={13} className="account-spin" aria-label="Salvando acesso" />}
      </legend>
      <div className="account-domain-access-options">
        <label className={`account-domain-access-option ${value === "private" ? "selected" : ""}`}>
          <input
            type="radio"
            name={name}
            value="private"
            checked={value === "private"}
            onChange={() => onChange("private")}
          />
          <LockKeyhole size={17} />
          <span>
            <strong>Privado</strong>
            <small>Somente a sua conta</small>
          </span>
        </label>
        <label className={`account-domain-access-option ${value === "public" ? "selected" : ""}`}>
          <input
            type="radio"
            name={name}
            value="public"
            checked={value === "public"}
            onChange={() => onChange("public")}
          />
          <Globe2 size={17} />
          <span>
            <strong>Público</strong>
            <small>Qualquer pessoa</small>
          </span>
        </label>
      </div>
      <p id={helpId}>
        Essa escolha será aplicada ao uso do domínio quando o recebimento estiver configurado.
      </p>
    </fieldset>
  );
}

function ApiDocumentation({
  origin,
  copy,
  openKeys,
}: {
  origin: string;
  copy: (value: string, label: string) => void;
  openKeys: () => void;
}) {
  const base = origin || "https://SEU_DOMINIO_GLIMB_MAIL";
  const domainsCurl = `curl '${base}/api/v1/domains' \\\n  -H 'Authorization: Bearer SUA_CHAVE_GLIMB'`;
  const mailCurl = `curl -X POST '${base}/api/v1/mail' \\\n  -H 'Authorization: Bearer SUA_CHAVE_GLIMB' \\\n  -H 'Content-Type: application/json' \\\n  -d '{"username":"minha-caixa","domain":"mailhihi.com"}'`;
  return (
    <div className="account-docs">
      <section className="account-section account-docs-intro">
        <span className="account-line-icon">
          <Code2 size={23} />
        </span>
        <div>
          <h2>Uma API simples para sua operação.</h2>
          <p>
            Faça chamadas HTTPS com uma chave da sua conta. As respostas são retornadas em JSON e
            consomem a cota mensal compartilhada entre suas chaves.
          </p>
          <button onClick={openKeys}>
            Gerenciar minhas chaves <ArrowUpRight size={13} />
          </button>
        </div>
      </section>
      <section className="account-section">
        <div className="account-doc-section-title">
          <span>01</span>
          <h2>Autenticação</h2>
        </div>
        <p>Envie sua chave no cabeçalho de cada chamada:</p>
        <CodeBlock
          code="Authorization: Bearer SUA_CHAVE_GLIMB"
          label="Copiar exemplo de autenticação"
          copy={copy}
        />
        <p className="account-field-note">
          Mantenha a chave no seu servidor. O limite do plano Free é de 1.000 chamadas por mês,
          somando todas as chaves.
        </p>
      </section>
      <section className="account-section">
        <div className="account-doc-section-title">
          <span>02</span>
          <h2>Listar domínios disponíveis</h2>
        </div>
        <div className="account-endpoint">
          <span>GET</span>
          <code>/api/v1/domains</code>
        </div>
        <p>Consulte a lista atual de domínios públicos para criar seu endereço.</p>
        <CodeBlock code={domainsCurl} label="Copiar chamada de domínios" copy={copy} />
      </section>
      <section className="account-section">
        <div className="account-doc-section-title">
          <span>03</span>
          <h2>Consultar uma caixa de entrada</h2>
        </div>
        <div className="account-endpoint">
          <span className="post">POST</span>
          <code>/api/v1/mail</code>
        </div>
        <p>
          Informe o nome e um dos domínios disponíveis. A resposta contém a lista de mensagens da
          caixa.
        </p>
        <CodeBlock code={mailCurl} label="Copiar chamada da caixa de entrada" copy={copy} />
        <div className="account-doc-parameters">
          <div>
            <code>username</code>
            <span>
              Nome do endereço. Até 64 caracteres: letras minúsculas, números, ponto, hífen e
              sublinhado.
            </span>
          </div>
          <div>
            <code>domain</code>
            <span>Domínio retornado pelo endpoint de domínios disponíveis.</span>
          </div>
          <div>
            <code>id</code>
            <span>Opcional. Identificador da mensagem para consultar seu conteúdo HTML.</span>
          </div>
        </div>
        <p className="account-field-note">
          Para ler uma mensagem, repita a chamada incluindo seu <code>id</code>. O retorno será{" "}
          <code>{'{"html":"..."}'}</code>. Trate o HTML recebido como conteúdo externo e sanitize
          antes de exibir.
        </p>
      </section>
      <section className="account-section">
        <div className="account-doc-section-title">
          <span>04</span>
          <h2>Erros e limites</h2>
        </div>
        <div className="account-error-table">
          <div>
            <code>400</code>
            <span>Parâmetros inválidos ou domínio indisponível.</span>
          </div>
          <div>
            <code>401</code>
            <span>Chave ausente, inválida ou revogada.</span>
          </div>
          <div>
            <code>403</code>
            <span>A caixa não permite consulta pública.</span>
          </div>
          <div>
            <code>429</code>
            <span>
              Limite atingido. Respeite o cabeçalho Retry-After e aguarde antes de tentar novamente.
            </span>
          </div>
          <div>
            <code>502 / 504</code>
            <span>O provedor está indisponível ou demorou para responder.</span>
          </div>
        </div>
        <div className="account-note">
          <CircleAlert size={17} />
          <p>
            A API atual consulta os domínios públicos do provedor. Domínios próprios precisam
            concluir a integração de recebimento antes de gerar caixas. As caixas públicas podem ser
            consultadas por quem souber o endereço.
          </p>
        </div>
      </section>
    </div>
  );
}
function CodeBlock({
  code,
  label,
  copy,
}: {
  code: string;
  label: string;
  copy: (value: string, label: string) => void;
}) {
  return (
    <div className="account-code-block">
      <pre>
        <code>{code}</code>
      </pre>
      <button
        className="account-icon-button"
        aria-label={label}
        title={label}
        onClick={() => copy(code, "Exemplo")}
      >
        <Copy size={15} />
      </button>
    </div>
  );
}
function AccountModal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  }, [close]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("button")?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
      if (event.key === "Tab") {
        const elements = panel.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),a,input:not(:disabled)",
        );
        if (!elements?.length) return;
        const first = elements[0]!;
        const last = elements[elements.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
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
  }, []);
  return (
    <div
      className="account-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        ref={panel}
        className="account-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
      >
        <div className="account-modal-heading">
          <h2 id="account-modal-title">{title}</h2>
          <button className="account-icon-button" aria-label="Fechar janela" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

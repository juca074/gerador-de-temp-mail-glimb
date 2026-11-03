import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Inbox, Loader2, RefreshCw, Shuffle, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getDomains, getMessage, listMessages } from "@/lib/mail.functions";

const STORE = "glimb-mail-address";

function randomName() {
  const a = crypto.getRandomValues(new Uint8Array(5));
  return (
    "glimb" +
    Array.from(a)
      .map((b) => (b % 36).toString(36))
      .join("")
  );
}

export function Mailbox() {
  const fetchDomains = useServerFn(getDomains);
  const fetchList = useServerFn(listMessages);
  const fetchOne = useServerFn(getMessage);

  const domainsQ = useQuery({
    queryKey: ["domains"],
    queryFn: () => fetchDomains(),
    staleTime: 3600_000,
  });
  const [username, setUsername] = useState("");
  const [domain, setDomain] = useState("");
  const [active, setActive] = useState<{ username: string; domain: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null");
      if (saved?.username && saved?.domain) {
        setUsername(saved.username);
        setDomain(saved.domain);
        setActive(saved);
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!domain && domainsQ.data?.length) setDomain(domainsQ.data[0] ?? "");
  }, [domainsQ.data, domain]);

  const address = active ? `${active.username}@${active.domain}` : "";

  const listQ = useQuery({
    queryKey: ["inbox", address],
    queryFn: () => fetchList({ data: active! }),
    enabled: !!active,
    refetchInterval: 10_000,
  });

  const msgQ = useQuery({
    queryKey: ["msg", address, openId],
    queryFn: () => fetchOne({ data: { ...active!, id: openId! } }),
    enabled: !!active && !!openId,
  });

  const create = (u = username) => {
    const name = u.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{0,39}$/.test(name)) {
      toast.error("Use letras minúsculas, números, ponto, hífen ou _ (até 40).");
      return;
    }
    if (!domain) return;
    const next = { username: name, domain };
    setUsername(name);
    setActive(next);
    setOpenId(null);
    localStorage.setItem(STORE, JSON.stringify(next));
  };

  const copy = async () => {
    await navigator.clipboard.writeText(address);
    toast.success("Endereço copiado");
  };

  const srcDoc = useMemo(() => {
    if (!msgQ.data) return "";
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; font-src https: data:"><base target="_blank"><style>body{font-family:system-ui,sans-serif;margin:16px;color:#1e293b;background:#fff;word-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${msgQ.data.html || "<p>(Mensagem sem conteúdo)</p>"}</body></html>`;
  }, [msgQ.data]);

  return (
    <div className="grid gap-6">
      <div className="rounded-3xl border bg-card p-4 shadow-card sm:p-6">
        <form
          className="flex flex-col gap-3 md:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <div className="flex flex-1 items-center overflow-hidden rounded-2xl border bg-surface focus-within:ring-2 focus-within:ring-ring">
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="seu-nome"
              aria-label="Nome do endereço"
              className="min-w-0 flex-1 bg-transparent px-4 py-3 font-mono text-sm outline-none"
            />
            <span className="px-1 text-muted-foreground">@</span>
            <select
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              aria-label="Domínio"
              className="max-w-[45%] bg-transparent py-3 pr-3 font-mono text-sm outline-none"
              disabled={!domainsQ.data}
            >
              {domainsQ.isLoading && <option>carregando…</option>}
              {domainsQ.data?.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => create(randomName())}
              disabled={!domain}
            >
              <Shuffle /> Aleatório
            </Button>
            <Button type="submit" size="lg" variant="brand" disabled={!domain}>
              Criar e-mail
            </Button>
          </div>
        </form>
        {domainsQ.isError && (
          <p className="mt-3 text-sm text-destructive">
            Não foi possível carregar os domínios agora. Tente novamente em instantes.
          </p>
        )}
        {active && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Seu endereço</p>
              <p className="truncate font-mono text-sm font-semibold sm:text-base">{address}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={copy}>
                <Copy /> Copiar
              </Button>
              <Button size="sm" variant="outline" onClick={() => create(randomName())}>
                <Shuffle /> Regenerar
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => listQ.refetch()}
                disabled={listQ.isFetching}
              >
                <RefreshCw className={listQ.isFetching ? "animate-spin" : ""} /> Atualizar
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="min-h-[360px] overflow-hidden rounded-3xl border bg-card shadow-card">
        {!active ? (
          <Empty
            title="Sua caixa de entrada aparece aqui."
            text="Escolha um nome ou gere um endereço aleatório."
          />
        ) : openId ? (
          <div className="flex h-full flex-col">
            <div className="flex items-start gap-3 border-b p-4">
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setOpenId(null)}
                aria-label="Voltar"
              >
                <ArrowLeft />
              </Button>
              <div className="min-w-0">
                <p className="truncate font-semibold">{msgQ.data?.subject || "(sem assunto)"}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {msgQ.data?.from} · {msgQ.data?.date}
                </p>
              </div>
            </div>
            {msgQ.isLoading ? (
              <div className="flex flex-1 items-center justify-center p-10">
                <Loader2 className="animate-spin text-muted-foreground" />
              </div>
            ) : msgQ.isError ? (
              <p className="p-6 text-sm text-destructive">Não foi possível abrir esta mensagem.</p>
            ) : (
              <iframe
                title="Conteúdo da mensagem"
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                srcDoc={srcDoc}
                className="h-[560px] w-full bg-card"
              />
            )}
          </div>
        ) : listQ.isLoading ? (
          <div className="flex items-center justify-center p-16">
            <Loader2 className="animate-spin text-muted-foreground" />
          </div>
        ) : listQ.isError ? (
          <Empty
            title="Não foi possível carregar a caixa."
            text="O serviço de e-mail não respondeu. Tente atualizar."
          />
        ) : !listQ.data?.length ? (
          <Empty
            title="Nenhuma mensagem ainda."
            text="Envie algo para este endereço — verificamos a cada 10 segundos."
          />
        ) : (
          <ul className="divide-y">
            {listQ.data.map((m) => (
              <li key={m.id}>
                <button
                  onClick={() => setOpenId(m.id)}
                  className="flex w-full items-start gap-3 p-4 text-left transition hover:bg-muted"
                >
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-gradient-brand" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {m.subject || "(sem assunto)"}
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">{m.from}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{m.date}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 p-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
        <Inbox />
      </span>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

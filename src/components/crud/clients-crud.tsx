"use client";

import Link from "next/link";
import { createClient, deleteClient, updateClient } from "@/app/actions/clients";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { ClientProcessMatcher } from "@/components/dashboard/client-process-matcher";
import { useMemo, useState } from "react";

function maskCpfCnpj(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0,3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6)}`;
  if (d.length <= 11) return `${d.slice(0,3)}.${d.slice(3,6)}.${d.slice(6,9)}-${d.slice(9)}`;
  if (d.length <= 12) return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8)}`;
  if (d.length <= 13) return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}`;
  return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}`;
}

function maskPhone(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0,2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0,2)}) ${d.slice(2,6)}-${d.slice(6)}`;
  return `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7)}`;
}

type DataProvider = "DATAJUD" | "JUDIT";
export type ClientCompanyOption = {
  id: string;
  name: string;
  defaultDataProvider: DataProvider;
};
export type ClientItem = {
  id: string;
  name: string;
  username: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  cpfCnpj: string | null;
  companyId: string | null;
  companyName: string | null;
  processDataProvider: DataProvider;
  juditTrackingDefault: boolean;
};

export function ClientsCrud({
  clients,
  companies,
  canSelectCompany,
}: {
  clients: ClientItem[];
  companies: ClientCompanyOption[];
  canSelectCompany: boolean;
}) {
  const [openCreate, setOpenCreate] = useState(false);
  const [deleting, setDeleting] = useState<ClientItem | null>(null);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.cpfCnpj ?? "").toLowerCase().includes(q)
    );
  }, [clients, search]);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkbg shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-darkline px-6 py-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Clientes</h2>
          <p className="mt-0.5 text-sm text-slate-400 dark:text-slate-500">
            {clients.length} {clients.length === 1 ? "cliente cadastrado" : "clientes cadastrados"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenCreate(true)}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
        >
          <PlusIcon />
          <span className="hidden sm:inline">Novo cliente</span>
          <span className="sm:hidden">Novo</span>
        </button>
      </div>

      {/* ── Search ── */}
      <div className="border-b border-slate-100 dark:border-darkline px-5 py-3">
        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome ou CPF/CNPJ…"
            className="w-full rounded-lg border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel py-2 pl-9 pr-4 text-sm text-slate-700 dark:text-slate-300 placeholder-slate-400 outline-none transition focus:border-brand focus:bg-white dark:focus:bg-darkbg focus:ring-2 focus:ring-brand/20"
          />
        </div>
      </div>

      {/* ── Empty states ── */}
      {clients.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center">
          <UserEmptyIcon />
          <p className="text-sm font-medium text-slate-500">Nenhum cliente cadastrado</p>
          <p className="text-xs text-slate-400">Clique em &ldquo;Novo cliente&rdquo; para adicionar</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-16 text-center">
          <UserEmptyIcon />
          <p className="text-sm font-medium text-slate-500">Nenhum cliente encontrado</p>
          <p className="text-xs text-slate-400">Tente outro termo de busca</p>
        </div>
      ) : (
        <>
          {/* ── Mobile: card grid ── */}
          <div className="grid gap-4 p-5 sm:hidden">
            {filtered.map((c) => {
              const initials = c.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
              return (
                <div key={c.id} className="group relative flex flex-col rounded-2xl border border-slate-200 dark:border-darkline bg-white dark:bg-darkbg shadow-sm transition hover:shadow-md hover:border-brand/30">
                  <Link href={`/dashboard/clientes/${c.id}`} className="flex flex-1 flex-col p-5 gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-slate-100">{c.name}</p>
                        {c.cpfCnpj && <p className="truncate text-xs text-slate-400 dark:text-slate-500">{c.cpfCnpj}</p>}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {c.email && (
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <MailIcon />
                          <span className="truncate">{c.email}</span>
                        </div>
                      )}
                      {c.phone && (
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <PhoneIcon />
                          <span className="truncate">{c.phone}</span>
                        </div>
                      )}
                      {canSelectCompany && c.companyName && (
                        <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500">
                          <BuildingIcon />
                          <span className="truncate">{c.companyName}</span>
                        </div>
                      )}
                    </div>
                  </Link>
                  <div className="flex items-center justify-between border-t border-slate-100 dark:border-darkline px-5 py-3">
                    <span className="text-xs text-slate-400 dark:text-slate-500">@{c.username}</span>
                    <div className="flex items-center gap-2">
                      <ClientProcessMatcher clientId={c.id} clientName={c.name} cpfCnpj={c.cpfCnpj} />
                      <button
                        type="button"
                        onClick={() => setDeleting(c)}
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                        title="Excluir"
                        aria-label={`Excluir ${c.name}`}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Desktop: table list ── */}
          <div className="hidden sm:block">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 dark:border-darkline bg-slate-50 dark:bg-darkpanel">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Cliente</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">E-mail</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Telefone</th>
                  {canSelectCompany && (
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Escritório</th>
                  )}
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-darkline">
                {filtered.map((c) => {
                  const initials = c.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
                  return (
                    <tr key={c.id} className="group transition hover:bg-slate-50 dark:hover:bg-darkpanel/50">
                      <td className="px-6 py-3">
                        <Link href={`/dashboard/clientes/${c.id}`} className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900 dark:text-slate-100 group-hover:text-brand">{c.name}</p>
                            {c.cpfCnpj && <p className="truncate text-xs text-slate-400 dark:text-slate-500">{c.cpfCnpj}</p>}
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {c.email ? (
                          <span className="truncate block max-w-[180px]">{c.email}</span>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                        {c.phone ?? <span className="text-slate-300 dark:text-slate-600">—</span>}
                      </td>
                      {canSelectCompany && (
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">
                          {c.companyName ?? <span className="text-slate-300 dark:text-slate-600">—</span>}
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                        <ClientProcessMatcher clientId={c.id} clientName={c.name} cpfCnpj={c.cpfCnpj} />
                        <button
                          type="button"
                          onClick={() => setDeleting(c)}
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                          title="Excluir"
                          aria-label={`Excluir ${c.name}`}
                        >
                          <TrashIcon />
                        </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Novo cliente">
        <ClientCreateForm
          companies={companies}
          canSelectCompany={canSelectCompany}
          onSubmitted={() => setOpenCreate(false)}
        />
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={deleting ? `Deseja realmente excluir o cliente "${deleting.name}"? Esta ação não poderá ser desfeita.` : ""}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData();
          fd.set("id", deleting.id);
          void deleteClient(fd);
          setDeleting(null);
        }}
      />
    </section>
  );
}

/* ── Tab bar ── */

type TabId = "pessoal" | "acesso";

function FormTabs({ active, onChange }: { active: TabId; onChange: (t: TabId) => void }) {
  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "pessoal", label: "Dados pessoais", icon: <UserTabIcon /> },
    { id: "acesso", label: "Dados de acesso", icon: <KeyTabIcon /> },
  ];
  return (
    <div className="mb-5 flex gap-1 rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-all ${
            active === t.id
              ? "bg-white dark:bg-darkline text-brand shadow-sm ring-1 ring-slate-200 dark:ring-darkline"
              : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          }`}
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ── Create form ── */

function ClientCreateForm({ companies, canSelectCompany, onSubmitted }: { companies: ClientCompanyOption[]; canSelectCompany: boolean; onSubmitted: () => void }) {
  const [tab, setTab] = useState<TabId>("pessoal");
  const [cpfCnpj, setCpfCnpj] = useState("");
  const [phone, setPhone] = useState("");
  const defaultCompanyId = !canSelectCompany && companies.length === 1 ? companies[0].id : "";
  const [selectedCompanyId, setSelectedCompanyId] = useState(defaultCompanyId);
  const [processDataProvider, setProcessDataProvider] = useState<DataProvider>("DATAJUD");
  const [juditTrackingDefault, setJuditTrackingDefault] = useState(false);

  return (
    <form action={async (fd) => { await createClient(fd); onSubmitted(); }}>
      <FormTabs active={tab} onChange={setTab} />

      {/* ── Aba: Dados pessoais ── */}
      <div className={tab === "pessoal" ? "grid gap-4 sm:grid-cols-2" : "hidden"}>
        <Field label="Nome" name="name" required />
        <div>
          <label className={labelCls}>CPF / CNPJ (opcional)</label>
          <input name="cpfCnpj" value={cpfCnpj} onChange={(e) => setCpfCnpj(maskCpfCnpj(e.target.value))} inputMode="numeric" placeholder="000.000.000-00 ou 00.000.000/0001-00" className={inputCls} />
        </div>
        <Field label="E-mail (opcional)" name="email" type="email" />
        <div>
          <label className={labelCls}>Telefone (opcional)</label>
          <input name="phone" type="tel" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="numeric" placeholder="(11) 99999-9999" className={inputCls} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>Endereço (opcional)</label>
          <input name="address" className={inputCls} placeholder="Rua, número, bairro, cidade" />
        </div>
        {canSelectCompany ? (
          <div>
            <label className={labelCls}>Escritório</label>
            <select
              name="companyId"
              required
              value={selectedCompanyId}
              onChange={(event) => {
                const companyId = event.target.value;
                setSelectedCompanyId(companyId);
                setProcessDataProvider("DATAJUD");
                setJuditTrackingDefault(false);
              }}
              className={inputCls}
            >
              <option value="">Selecione...</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        ) : (
          <input type="hidden" name="companyId" value={defaultCompanyId} />
        )}
        <div className="sm:col-span-2">
          <label className={labelCls}>Fonte dos processos deste cliente</label>
          <select
            name="processDataProvider"
            value={processDataProvider}
            onChange={(event) => setProcessDataProvider(event.target.value as DataProvider)}
            className={inputCls}
          >
            <option value="DATAJUD">DataJud (CNJ)</option>
            <option value="JUDIT">Judit</option>
          </select>
          <p className="mt-1 text-xs text-slate-500">
            Novos clientes começam em DataJud; você pode escolher Judit para este cliente. Isso não ativa consultas recorrentes, que exigem ativação separada por processo.
          </p>
        </div>
        {processDataProvider === "JUDIT" && (
          <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium text-amber-900">
              <input
                type="checkbox"
                name="juditTrackingDefault"
                checked={juditTrackingDefault}
                onChange={(event) => setJuditTrackingDefault(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-amber-700"
              />
              <span>Usar monitoramento Judit como padrão para novos processos deste cliente</span>
            </label>
            <p className="mt-1 pl-6 text-xs text-amber-800">
              Não altera processos existentes. Cada novo processo pedirá confirmação antes de ativar o monitoramento permanente e diário.
            </p>
          </div>
        )}
        <div className="sm:col-span-2 flex justify-end pt-2">
          <button
            type="button"
            onClick={() => setTab("acesso")}
            className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-darkline"
          >
            Próximo
            <ChevronRightIcon />
          </button>
        </div>
      </div>

      {/* ── Aba: Dados de acesso ── */}
      <div className={tab === "acesso" ? "grid gap-4 sm:grid-cols-2" : "hidden"}>
        <div className="sm:col-span-2 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-xs text-amber-700">
          <span className="font-semibold">Opcional.</span> Se não preencher, o cliente será cadastrado sem acesso ao sistema. Você poderá configurar o acesso depois, na edição.
        </div>
        <Field label="Username (opcional)" name="username" placeholder="ex: joao.silva" />
        <Field label="Senha inicial (opcional)" name="password" type="password" minLength={6} placeholder="Mínimo 6 caracteres" />
        <div className="sm:col-span-2 flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setTab("pessoal")}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-darkline"
          >
            <ChevronLeftIcon />
            Voltar
          </button>
          <SubmitBtn>Criar cliente</SubmitBtn>
        </div>
      </div>
    </form>
  );
}

/* ── Edit form ── */

export function ClientEditForm({ client, companies, canSelectCompany, onSubmitted }: { client: ClientItem; companies: ClientCompanyOption[]; canSelectCompany: boolean; onSubmitted: () => void }) {
  const [tab, setTab] = useState<TabId>("pessoal");
  const [cpfCnpj, setCpfCnpj] = useState(maskCpfCnpj(client.cpfCnpj ?? ""));
  const [phone, setPhone] = useState(maskPhone(client.phone ?? ""));
  const [processDataProvider, setProcessDataProvider] = useState<DataProvider>(client.processDataProvider);
  const [juditTrackingDefault, setJuditTrackingDefault] = useState(client.juditTrackingDefault);

  return (
    <form action={async (fd) => {
      const result = await updateClient(fd);
      if (result.warning) window.alert(result.warning);
      onSubmitted();
    }}>
      <input type="hidden" name="id" value={client.id} />
      <FormTabs active={tab} onChange={setTab} />

      {/* ── Aba: Dados pessoais ── */}
      <div className={tab === "pessoal" ? "grid gap-4 sm:grid-cols-2" : "hidden"}>
        <Field label="Nome" name="name" required defaultValue={client.name} />
        <div>
          <label className={labelCls}>CPF / CNPJ (opcional)</label>
          <input name="cpfCnpj" value={cpfCnpj} onChange={(e) => setCpfCnpj(maskCpfCnpj(e.target.value))} inputMode="numeric" placeholder="000.000.000-00 ou 00.000.000/0001-00" className={inputCls} />
        </div>
        <Field label="E-mail (opcional)" name="email" type="email" defaultValue={client.email ?? ""} />
        <div>
          <label className={labelCls}>Telefone (opcional)</label>
          <input name="phone" type="tel" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="numeric" placeholder="(11) 99999-9999" className={inputCls} />
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>Endereço (opcional)</label>
          <input name="address" defaultValue={client.address ?? ""} className={inputCls} placeholder="Rua, número, bairro, cidade" />
        </div>
        {canSelectCompany ? (
          <div>
            <label className={labelCls}>Escritório</label>
            <select name="companyId" required defaultValue={client.companyId ?? ""} className={inputCls}>
              <option value="">Selecione...</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        ) : (
          <input type="hidden" name="companyId" value={client.companyId ?? ""} />
        )}
        <div className="sm:col-span-2">
          <label className={labelCls}>Fonte padrão dos processos deste cliente</label>
          <select
            name="processDataProvider"
            value={processDataProvider}
            onChange={(event) => {
              const nextProvider = event.target.value as DataProvider;
              setProcessDataProvider(nextProvider);
              if (nextProvider !== "JUDIT") setJuditTrackingDefault(false);
            }}
            className={inputCls}
          >
            <option value="DATAJUD">DataJud (CNJ)</option>
            <option value="JUDIT">Judit</option>
          </select>
          <p className="mt-1 text-xs text-slate-500">
            Processos sem monitoramento ativo herdarão esta fonte. Processos com monitoramento permanente continuam explicitamente na Judit; a nova fonte vale para processos futuros.
          </p>
        </div>
        {processDataProvider === "JUDIT" ? (
          <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
            <label className="flex cursor-pointer items-start gap-2.5 text-sm font-medium text-amber-900">
              <input
                type="checkbox"
                name="juditTrackingDefault"
                checked={juditTrackingDefault}
                onChange={(event) => setJuditTrackingDefault(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-amber-700"
              />
              <span>Usar monitoramento Judit como padrão para novos processos deste cliente</span>
            </label>
            <p className="mt-1 pl-6 text-xs text-amber-800">
              Só vale para processos novos; não desativa os monitoramentos permanentes já ativos.
            </p>
          </div>
        ) : (
          <input type="hidden" name="juditTrackingDefault" value="false" />
        )}
        <div className="sm:col-span-2 flex justify-end pt-2">
          <button
            type="button"
            onClick={() => setTab("acesso")}
            className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-darkline"
          >
            Próximo
            <ChevronRightIcon />
          </button>
        </div>
      </div>

      {/* ── Aba: Dados de acesso ── */}
      <div className={tab === "acesso" ? "grid gap-4 sm:grid-cols-2" : "hidden"}>
        <Field label="Username" name="username" required minLength={3} defaultValue={client.username} />
        <div className="min-w-0">
          <label className={labelCls}>Nova senha</label>
          <input
            name="newPassword"
            type="password"
            minLength={6}
            className={inputCls}
            placeholder="Deixe em branco para manter a atual"
            autoComplete="new-password"
          />
        </div>
        <div className="sm:col-span-2 flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setTab("pessoal")}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-darkline"
          >
            <ChevronLeftIcon />
            Voltar
          </button>
          <SubmitBtn>Salvar alterações</SubmitBtn>
        </div>
      </div>
    </form>
  );
}

/* ── Shared UI ── */

const inputCls = "mt-1 w-full rounded-xl border border-slate-200 dark:border-darkline bg-slate-50 dark:bg-darkpanel px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none transition focus:border-brand focus:bg-white dark:focus:bg-darkbg focus:ring-2 focus:ring-brand/10";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

function Field({ label, name, type = "text", required, minLength, defaultValue, placeholder }: { label: string; name: string; type?: string; required?: boolean; minLength?: number; defaultValue?: string; placeholder?: string }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <input name={name} type={type} required={required} minLength={minLength} defaultValue={defaultValue} placeholder={placeholder} className={inputCls} />
    </div>
  );
}

function SubmitBtn({ children }: { children: React.ReactNode }) {
  return (
    <button type="submit" className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600">
      {children}
    </button>
  );
}

/* ── Icons ── */

function PlusIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>;
}

function EyeIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>;
}

function EditIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" /></svg>;
}

function TrashIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg>;
}

function UserEmptyIcon() {
  return <svg className="h-10 w-10 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 7.5a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0115 0" /></svg>;
}

function SearchIcon({ className }: { className?: string }) {
  return <svg className={`h-4 w-4 ${className ?? ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" /></svg>;
}

function UserTabIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" /></svg>;
}

function KeyTabIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="7.5" cy="15.5" r="5.5" /><path d="m21 2-9.6 9.6M15.5 7.5 18 5l3 1.5L19.5 9" /></svg>;
}

function ChevronRightIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>;
}

function ChevronLeftIcon() {
  return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>;
}

function MailIcon() {
  return <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>;
}

function PhoneIcon() {
  return <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.5 1.18h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L7.91 8.91a16 16 0 0 0 6.72 6.72l1.06-1.06a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" /></svg>;
}

function BuildingIcon() {
  return <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M3.75 21h16.5M6 21V6.75L12 4.5l6 2.25V21" /><path d="M9 10.5h.01M15 10.5h.01M9 14.25h.01M15 14.25h.01" /></svg>;
}

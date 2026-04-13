"use client";

import { createCompany, deleteCompanyByForm, updateCompany } from "@/app/actions/companies";
import { AppModal } from "@/components/ui/app-modal";
import { ConfirmDeleteModal } from "@/components/ui/confirm-delete-modal";
import { cities, states } from "estados-cidades";
import { useMemo, useState } from "react";

type Company = { id: string; name: string; cnpj: string; state: string; city: string; slug: string | null };

export function CompaniesCrud({ companies }: { companies: Company[] }) {
  const [openCreate, setOpenCreate] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [deleting, setDeleting] = useState<Company | null>(null);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Escritórios</h2>
          <p className="mt-0.5 text-sm text-slate-400">
            {companies.length} {companies.length === 1 ? "escritório cadastrado" : "escritórios cadastrados"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenCreate(true)}
          className="flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600"
        >
          <PlusIcon />
          Novo escritório
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100">
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Nome</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">CNPJ</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Localização</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">Link de acesso</th>
              <th className="px-6 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            {companies.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <div className="flex flex-col items-center gap-2 py-16 text-center">
                    <BuildingEmptyIcon />
                    <p className="text-sm font-medium text-slate-500">Nenhum escritório cadastrado</p>
                    <p className="text-xs text-slate-400">Clique em "Novo escritório" para adicionar</p>
                  </div>
                </td>
              </tr>
            )}
            {companies.map((c) => {
              const initials = c.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
              const slugUrl = c.slug ? `/${c.slug}` : null;
              return (
                <tr key={c.id} className="group border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50/70">
                  <td className="px-6 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand">
                        {initials}
                      </div>
                      <span className="font-medium text-slate-900">{c.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-3.5 font-mono text-xs text-slate-500">{formatCnpj(c.cnpj)}</td>
                  <td className="px-6 py-3.5 text-slate-500">{c.city} / {c.state}</td>
                  <td className="px-6 py-3.5">
                    {slugUrl ? (
                      <a
                        href={slugUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-brand/20 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand transition hover:bg-brand/10"
                      >
                        <LinkIcon />
                        /{c.slug}
                      </a>
                    ) : (
                      <span className="text-xs text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-6 py-3.5">
                    <div className="flex justify-end gap-1">
                      <button type="button" onClick={() => setEditing(c)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand" title="Editar">
                        <EditIcon />
                      </button>
                      <button type="button" onClick={() => setDeleting(c)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500" title="Excluir">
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

      <AppModal open={openCreate} onClose={() => setOpenCreate(false)} title="Novo escritório">
        <CompanyForm submitLabel="Criar escritório" onSubmitted={() => setOpenCreate(false)} action={createCompany} />
      </AppModal>

      <AppModal open={!!editing} onClose={() => setEditing(null)} title="Editar escritório">
        {editing && (
          <CompanyForm submitLabel="Salvar alterações" initial={editing} onSubmitted={() => setEditing(null)} action={updateCompany} />
        )}
      </AppModal>

      <ConfirmDeleteModal
        open={!!deleting}
        description={deleting ? `Deseja realmente excluir "${deleting.name}"? Esta ação não poderá ser desfeita.` : ""}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const fd = new FormData(); fd.set("id", deleting.id);
          void deleteCompanyByForm(fd); setDeleting(null);
        }}
      />
    </section>
  );
}

function CompanyForm({ action, submitLabel, initial, onSubmitted }: { action: (fd: FormData) => Promise<void>; submitLabel: string; initial?: Company; onSubmitted: () => void }) {
  const [stateValue, setStateValue] = useState(initial?.state ?? "");
  const [cnpjValue, setCnpjValue] = useState(formatCnpj(initial?.cnpj ?? ""));
  const [slugValue, setSlugValue] = useState(initial?.slug ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const cityOptions = useMemo(() => (stateValue ? cities(stateValue) : []), [stateValue]);

  return (
    <form
      action={async (fd) => {
        setFormError(null);
        try {
          await action(fd);
          onSubmitted();
        } catch (e) {
          setFormError(e instanceof Error ? e.message : "Ocorreu um erro ao salvar");
        }
      }}
      className="grid gap-4 sm:grid-cols-2"
    >
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="sm:col-span-2">
        <label className={labelCls}>Nome</label>
        <input name="name" defaultValue={initial?.name} required className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>CNPJ</label>
        <input name="cnpj" value={cnpjValue} onChange={(e) => setCnpjValue(maskCnpj(e.target.value))} inputMode="numeric" placeholder="00.000.000/0000-00" maxLength={18} required className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>Estado</label>
        <select name="state" defaultValue={initial?.state ?? ""} onChange={(e) => setStateValue(e.target.value)} required className={inputCls}>
          <option value="">Selecione...</option>
          {states().map((uf) => <option key={uf} value={uf}>{STATE_NAMES[uf] ?? uf}</option>)}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className={labelCls}>Cidade</label>
        <select name="city" defaultValue={initial?.city} required disabled={!stateValue} className={`${inputCls} disabled:cursor-not-allowed disabled:opacity-60`}>
          <option value="">{stateValue ? "Selecione..." : "Selecione um estado primeiro"}</option>
          {cityOptions.map((city) => <option key={city} value={city}>{city}</option>)}
        </select>
      </div>

      {/* Slug */}
      <div className="sm:col-span-2">
        <label className={labelCls}>Slug de acesso (opcional)</label>
        <div className="mt-1 flex items-center rounded-xl border border-slate-200 bg-slate-50 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/10">
          <span className="select-none border-r border-slate-200 px-3 py-2.5 text-sm text-slate-400">advocatus.app/</span>
          <input
            name="slug"
            value={slugValue}
            onChange={(e) => setSlugValue(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            placeholder="nome-do-escritorio"
            className="flex-1 bg-transparent px-3 py-2.5 text-sm text-slate-900 outline-none"
          />
        </div>
        <p className="mt-1 text-xs text-slate-400">Somente letras minúsculas, números e hífens. Mínimo 3 caracteres.</p>
      </div>

      {formError && (
        <div className="sm:col-span-2">
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>
        </div>
      )}

      <div className="sm:col-span-2 flex justify-end pt-2">
        <button type="submit" className="flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-600">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

const inputCls = "mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand focus:bg-white focus:ring-2 focus:ring-brand/10";
const labelCls = "block text-xs font-semibold uppercase tracking-wide text-slate-500";

const STATE_NAMES: Record<string, string> = { AC:"Acre",AL:"Alagoas",AP:"Amapa",AM:"Amazonas",BA:"Bahia",CE:"Ceara",DF:"Distrito Federal",ES:"Espirito Santo",GO:"Goias",MA:"Maranhao",MT:"Mato Grosso",MS:"Mato Grosso do Sul",MG:"Minas Gerais",PA:"Para",PB:"Paraiba",PR:"Parana",PE:"Pernambuco",PI:"Piaui",RJ:"Rio de Janeiro",RN:"Rio Grande do Norte",RS:"Rio Grande do Sul",RO:"Rondonia",RR:"Roraima",SC:"Santa Catarina",SP:"Sao Paulo",SE:"Sergipe",TO:"Tocantins" };

function formatCnpj(v: string) { const d = v.replace(/\D/g,""); if(d.length!==14)return v; return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,"$1.$2.$3/$4-$5"); }
function maskCnpj(v: string) { const d=v.replace(/\D/g,"").slice(0,14); if(d.length<=2)return d; if(d.length<=5)return`${d.slice(0,2)}.${d.slice(2)}`; if(d.length<=8)return`${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5)}`; if(d.length<=12)return`${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8)}`; return`${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}`; }

function PlusIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>; }
function EditIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"/></svg>; }
function TrashIcon() { return <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>; }
function BuildingEmptyIcon() { return <svg className="h-10 w-10 text-slate-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 21h16.5M6 21V6.75L12 4.5l6 2.25V21M9 21v-4.5h6V21"/></svg>; }
function LinkIcon() { return <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>; }

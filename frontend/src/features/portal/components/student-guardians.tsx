"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SimpleForm } from "@/components/forms/simple-form";
import { SecretBanner } from "@/features/users";
import { useCan } from "@/hooks/use-permissions";
import { useDebounce } from "@/hooks/use-debounce";
import { api, ApiError } from "@/lib/api/client";

interface Linked { guardian_id: string; first_name: string; last_name: string; phone: string | null; email: string | null; has_account: boolean; relationship: string; is_primary: boolean }
interface GuardianView { id: string; first_name: string; last_name: string; phone: string | null; email: string | null; has_account: boolean }
interface Account { user_id: string; email: string; temporary_password: string | null }
const RELATIONS = ["mother", "father", "guardian", "other"];

/** Section de la fiche élève : responsables légaux et accès au portail (personnel). */
export function StudentGuardians({ studentId }: { studentId: string }) {
  const t = useTranslations("portal.staff");
  const qc = useQueryClient();
  const canEdit = useCan("students.student.update");
  const canAccount = useCan("users.user.create");
  const list = useQuery({ queryKey: ["guardians", studentId], queryFn: () => api<Linked[]>(`/students/${studentId}/guardians`) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["guardians", studentId] });
  const [secret, setSecret] = useState<{ email: string; password: string } | null>(null);
  const [rel, setRel] = useState("guardian");
  const [q, setQ] = useState("");
  const dq = useDebounce(q);
  const found = useQuery({ queryKey: ["guardian-search", dq], queryFn: () => api<GuardianView[]>(`/guardians?q=${encodeURIComponent(dq)}`), enabled: dq.trim().length >= 2 });
  const link = useMutation({ mutationFn: (g: { id: string; relationship: string }) => api(`/students/${studentId}/guardians`, { method: "POST", body: JSON.stringify({ guardian_id: g.id, relationship: g.relationship, is_primary: (list.data?.length ?? 0) === 0 }) }), onSuccess: refresh });
  const unlink = useMutation({ mutationFn: (gid: string) => api(`/students/${studentId}/guardians/${gid}`, { method: "DELETE" }), onSuccess: refresh });
  const account = useMutation({
    mutationFn: (gid: string) => api<Account>(`/guardians/${gid}/portal-account`, { method: "POST" }),
    onSuccess: (a) => { setSecret({ email: a.email, password: a.temporary_password ?? "" }); refresh(); },
  });
  const studentAccount = useMutation({
    mutationFn: (email: string) => api<Account>(`/students/${studentId}/portal-account`, { method: "POST", body: JSON.stringify({ email }) }),
    onSuccess: (a) => setSecret({ email: a.email, password: a.temporary_password ?? "" }),
  });
  const failure = [link.error, unlink.error, account.error].find(Boolean);
  const btn = "rounded-md border border-ardoise/30 px-3 py-1 text-sm";

  return (
    <section aria-labelledby="guardians" className="space-y-4 border-t border-ardoise/15 pt-5">
      <h2 id="guardians" className="font-display text-xl font-semibold">{t("title")}</h2>
      {secret && <SecretBanner secret={secret} onClose={() => setSecret(null)} />}
      {failure && <p role="alert" className="text-red-700">{failure instanceof ApiError ? failure.message : t("error")}</p>}
      {list.data && (list.data.length === 0 ? <p className="text-gris">{t("empty")}</p> : (
        <ul className="divide-y divide-ardoise/10 rounded-lg border border-ardoise/15 bg-white">
          {list.data.map((g) => (
            <li key={g.guardian_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <span>
                <span className="font-medium">{g.last_name.toUpperCase()} {g.first_name}</span> <span className="text-gris">({t(`rel.${g.relationship}`)}{g.is_primary ? ` · ${t("primary")}` : ""})</span>
                <span className="block text-sm text-gris">{[g.phone, g.email].filter(Boolean).join(" · ") || "—"}</span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {g.has_account ? <span className="text-sm text-vert">{t("hasAccount")}</span>
                  : canEdit && canAccount && g.email && <button className={btn} onClick={() => account.mutate(g.guardian_id)}>{t("createAccess")}</button>}
                {canEdit && <button className={btn} onClick={() => unlink.mutate(g.guardian_id)}>{t("remove")}</button>}
              </span>
            </li>
          ))}
        </ul>
      ))}
      {canEdit && (
        <div className="space-y-4 rounded-lg border border-ardoise/15 bg-white p-4">
          <label className="block">{t("relationship")}
            <select value={rel} onChange={(e) => setRel(e.target.value)} className="ml-2 rounded-md border border-ardoise/30 px-2 py-1">{RELATIONS.map((r) => <option key={r} value={r}>{t(`rel.${r}`)}</option>)}</select>
          </label>
          <div>
            <input type="search" aria-label={t("searchExisting")} placeholder={t("searchExisting")} value={q} onChange={(e) => setQ(e.target.value)} className="w-full rounded-md border border-ardoise/30 px-3 py-2" />
            <ul className="mt-2 space-y-1">
              {found.data?.filter((g) => !list.data?.some((l) => l.guardian_id === g.id)).map((g) => (
                <li key={g.id} className="flex items-center justify-between text-sm"><span>{g.last_name.toUpperCase()} {g.first_name} <span className="text-gris">{g.email ?? g.phone ?? ""}</span></span><button className={btn} onClick={() => link.mutate({ id: g.id, relationship: rel })}>{t("link")}</button></li>
              ))}
            </ul>
          </div>
          <details>
            <summary className="cursor-pointer font-medium">{t("addNew")}</summary>
            <div className="mt-3">
              <SimpleForm requiredMessage={t("required")} submitLabel={t("addAction")}
                onSubmit={async (v) => {
                  const g = await api<GuardianView>("/guardians", { method: "POST", body: JSON.stringify({ first_name: v.first_name, last_name: v.last_name, email: v.email || null, phone: v.phone || null }) });
                  await link.mutateAsync({ id: g.id, relationship: rel });
                }}
                fields={[{ name: "first_name", label: t("firstName"), required: true }, { name: "last_name", label: t("lastName"), required: true }, { name: "email", label: t("email"), type: "email" }, { name: "phone", label: t("phone") }]} />
            </div>
          </details>
          {canAccount && (
            <details>
              <summary className="cursor-pointer font-medium">{t("studentAccess")}</summary>
              <div className="mt-3">
                <SimpleForm requiredMessage={t("required")} submitLabel={t("createAccess")} onSubmit={(v) => studentAccount.mutateAsync(v.email ?? "")} fields={[{ name: "email", label: t("email"), type: "email", required: true }]} />
              </div>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

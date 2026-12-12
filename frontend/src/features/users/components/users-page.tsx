"use client";
import { useEffect, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { DataState, Table, td } from "@/features/academic/components/data-state";
import { useTeachers } from "@/features/academic/hooks/use-academic";
import { useCan } from "@/hooks/use-permissions";
import { useDebounce } from "@/hooks/use-debounce";
import { api, ApiError } from "@/lib/api/client";
import { useRoles, useUserActions, useUsers, type UserSummary } from "../hooks/use-users";

type Secret = { email: string; password: string };

export function SecretBanner({ secret, onClose }: { secret: Secret; onClose: () => void }) {
  const t = useTranslations("users");
  return (
    <div role="status" className="space-y-2 rounded-lg border-2 border-jaune bg-jaune/15 p-4">
      <p className="font-semibold">{t("secret.title", { email: secret.email })}</p>
      <p className="font-mono text-lg">{secret.password}</p>
      <p className="text-sm text-gris">{t("secret.note")}</p>
      <div className="flex gap-3">
        <button onClick={() => navigator.clipboard?.writeText(secret.password)} className="rounded-md border border-ardoise/30 bg-white px-3 py-1 text-sm">{t("secret.copy")}</button>
        <button onClick={onClose} className="rounded-md bg-ardoise px-3 py-1 text-sm font-semibold text-craie">{t("secret.done")}</button>
      </div>
    </div>
  );
}

function CreateUserForm({ onCreated }: { onCreated: (s: Secret, warning?: string) => void }) {
  const t = useTranslations("users");
  const roles = useRoles();
  const teachers = useTeachers(false);
  const { create } = useUserActions();
  const [v, setV] = useState({ email: "", first_name: "", last_name: "" });
  const [picked, setPicked] = useState<string[]>([]);
  const [teacherId, setTeacherId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const input = "mt-1 w-full rounded-md border border-ardoise/30 bg-white px-3 py-2";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setGeneral("");
    try {
      const res = await create.mutateAsync({ ...v, roles: picked });
      let warning: string | undefined;
      if (teacherId && picked.includes("teacher")) {
        await api(`/teachers/${teacherId}`, { method: "PATCH", body: JSON.stringify({ user_id: res.user.id }) }).catch((err) => { warning = err instanceof ApiError ? err.message : t("linkFailed"); });
      }
      onCreated({ email: res.user.email, password: res.temporary_password ?? "" }, warning);
      setV({ email: "", first_name: "", last_name: "" });
      setPicked([]);
      setTeacherId("");
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      const by: Record<string, string> = {};
      err.body.details.forEach((d) => d.field && (by[d.field] = d.message));
      setErrors(by);
      if (!Object.keys(by).length) setGeneral(err.message);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 rounded-lg border border-ardoise/15 bg-white p-5 sm:grid-cols-2">
      {(["email", "first_name", "last_name"] as const).map((f) => (
        <label key={f} className="block">{t(`form.${f}`)}
          <input type={f === "email" ? "email" : "text"} className={input} value={v[f]} onChange={(e) => setV({ ...v, [f]: e.target.value })} />
          {errors[f] && <span role="alert" className="text-sm text-red-700">{errors[f]}</span>}
        </label>
      ))}
      <fieldset className="sm:col-span-2">
        <legend className="mb-1">{t("form.roles")}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {roles.data?.map((r) => (
            <label key={r.code} className="flex items-center gap-2">
              <input type="checkbox" checked={picked.includes(r.code)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.code] : picked.filter((x) => x !== r.code))} />{r.name}
            </label>
          ))}
        </div>
        {errors.roles && <span role="alert" className="text-sm text-red-700">{errors.roles}</span>}
      </fieldset>
      {picked.includes("teacher") && (
        <label className="block sm:col-span-2">{t("form.linkTeacher")}
          <select className={input} value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
            <option value="">{t("form.noLink")}</option>
            {teachers.data?.filter((x) => !x.user_id).map((x) => <option key={x.id} value={x.id}>{x.last_name.toUpperCase()} {x.first_name}</option>)}
          </select>
        </label>
      )}
      <div className="sm:col-span-2">
        {general && <p role="alert" className="mb-2 text-red-700">{general}</p>}
        <button disabled={create.isPending} className="rounded-md bg-vert px-4 py-2 font-semibold text-white disabled:opacity-60">{t("form.create")}</button>
      </div>
    </form>
  );
}

export function UsersPage() {
  const t = useTranslations("users");
  const f = useFormatter();
  const [q, setQ] = useState("");
  const dq = useDebounce(q);
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [dq]);
  const list = useUsers({ page, q: dq });
  const roles = useRoles();
  const { setStatus, setRoles, reset } = useUserActions();
  const canCreate = useCan("users.user.create");
  const canUpdate = useCan("users.user.update");
  const canRoles = useCan("users.role.manage");
  const [secret, setSecret] = useState<Secret | null>(null);
  const [warning, setWarning] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const failure = [setStatus.error, setRoles.error, reset.error].find(Boolean);
  const roleName = (code: string) => roles.data?.find((r) => r.code === code)?.name ?? code;
  const btn = "rounded-md border border-ardoise/30 px-3 py-1 text-sm";

  async function doReset(u: UserSummary) {
    const res = await reset.mutateAsync(u.id);
    setSecret({ email: u.email, password: res.temporary_password });
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <h1 className="font-display text-3xl font-semibold">{t("title")}</h1>
      {secret && <SecretBanner secret={secret} onClose={() => setSecret(null)} />}
      {warning && <p role="alert" className="text-red-700">{warning}</p>}
      <input type="search" aria-label={t("search")} placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} className="w-full rounded-md border border-ardoise/30 bg-white px-3 py-2" />
      <DataState isPending={list.isPending} error={list.error} />
      {failure && <p role="alert" className="text-red-700">{failure instanceof ApiError ? failure.message : t("error")}</p>}
      {list.data && (
        <>
          <Table heads={[t("name"), t("roles"), t("status"), t("lastLogin"), ""]}>
            {list.data.data.flatMap((u) => [
              <tr key={u.id}>
                <td className={td}><span className="font-medium">{u.last_name.toUpperCase()} {u.first_name}</span><span className="block text-sm text-gris">{u.email}</span></td>
                <td className={td}>{u.roles.length ? u.roles.map(roleName).join(", ") : "—"}</td>
                <td className={td}>{t(`state.${u.status}`)}{u.must_change_password && <span className="block text-sm text-gris">{t("mustChange")}</span>}</td>
                <td className={td}>{u.last_login_at ? f.dateTime(new Date(u.last_login_at), { dateStyle: "short", timeStyle: "short" }) : "—"}</td>
                <td className={`${td} space-x-2 whitespace-nowrap`}>
                  {canRoles && <button className={btn} onClick={() => { setEditing(editing === u.id ? null : u.id); setDraft(u.roles); }}>{t("editRoles")}</button>}
                  {canUpdate && <button className={btn} onClick={() => setStatus.mutate({ id: u.id, status: u.status === "active" ? "suspended" : "active" })}>{u.status === "active" ? t("suspend") : t("reactivate")}</button>}
                  {canUpdate && <button className={btn} onClick={() => doReset(u)}>{t("reset")}</button>}
                </td>
              </tr>,
              editing === u.id && (
                <tr key={`${u.id}-roles`}>
                  <td colSpan={5} className={`${td} bg-craie`}>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                      {roles.data?.map((r) => (
                        <label key={r.code} className="flex items-center gap-2"><input type="checkbox" checked={draft.includes(r.code)} onChange={(e) => setDraft(e.target.checked ? [...draft, r.code] : draft.filter((x) => x !== r.code))} />{r.name}</label>
                      ))}
                      <button className="rounded-md bg-vert px-3 py-1 text-sm font-semibold text-white" onClick={async () => { await setRoles.mutateAsync({ id: u.id, roles: draft }).catch(() => undefined); setEditing(null); }}>{t("saveRoles")}</button>
                    </div>
                  </td>
                </tr>
              ),
            ])}
          </Table>
          <nav className="flex items-center justify-between" aria-label="pagination">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={`${btn} disabled:opacity-40`}>{t("prev")}</button>
            <span className="text-gris">{t("pageOf", { page: list.data.meta.page, total: Math.max(1, list.data.meta.total_pages) })}</span>
            <button disabled={page >= list.data.meta.total_pages} onClick={() => setPage((p) => p + 1)} className={`${btn} disabled:opacity-40`}>{t("next")}</button>
          </nav>
        </>
      )}
      {canCreate && (
        <section aria-labelledby="newuser" className="space-y-3 border-t border-ardoise/15 pt-5">
          <h2 id="newuser" className="font-display text-xl font-semibold">{t("form.title")}</h2>
          <CreateUserForm onCreated={(s, w) => { setSecret(s); setWarning(w ?? ""); }} />
        </section>
      )}
    </main>
  );
}

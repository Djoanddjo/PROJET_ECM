"use client";
import { useState } from "react";
import { ApiError } from "@/lib/api/client";

export interface FieldDef {
  name: string;
  label: string;
  type?: "text" | "date" | "number" | "select" | "password" | "email";
  options?: { value: string; label: string }[];
  required?: boolean;
  defaultValue?: string;
}

interface Props {
  fields: FieldDef[];
  submitLabel: string;
  requiredMessage: string;
  onSubmit: (values: Record<string, string>) => Promise<unknown>;
}

/** Formulaire léger : contrôle « obligatoire » côté client ; le reste est validé par l'API (422 rattaché aux champs). */
export function SimpleForm({ fields, submitLabel, requiredMessage, onSubmit }: Props) {
  const initial = () => Object.fromEntries(fields.map((f) => [f.name, f.defaultValue ?? ""]));
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const missing = Object.fromEntries(fields.filter((f) => f.required && !values[f.name]?.trim()).map((f) => [f.name, requiredMessage]));
    setErrors(missing);
    setGeneral("");
    if (Object.keys(missing).length) return;
    setBusy(true);
    try {
      await onSubmit(values);
      setValues(initial());
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      const byField: Record<string, string> = {};
      err.body.details.forEach((d) => d.field && (byField[d.field] = d.message));
      setErrors(byField);
      if (!Object.keys(byField).length) setGeneral(err.body.details[0]?.message ?? err.message);
    } finally {
      setBusy(false);
    }
  }

  const input = "mt-1 w-full rounded-md border border-ardoise/30 bg-white px-3 py-2";
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 rounded-lg border border-ardoise/15 bg-white p-5 sm:grid-cols-2">
      {fields.map((f) => (
        <label key={f.name} className="block">
          {f.label}
          {f.type === "select" ? (
            <select className={input} value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}>
              <option value="" />
              {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : (
            <input type={f.type ?? "text"} className={input} value={values[f.name]} onChange={(e) => setValues({ ...values, [f.name]: e.target.value })} />
          )}
          {errors[f.name] && <span role="alert" className="text-sm text-red-700">{errors[f.name]}</span>}
        </label>
      ))}
      <div className="sm:col-span-2">
        {general && <p role="alert" className="mb-2 text-red-700">{general}</p>}
        <button disabled={busy} className="rounded-md bg-vert px-4 py-2 font-semibold text-white disabled:opacity-60">{submitLabel}</button>
      </div>
    </form>
  );
}

"use client";

import { useState } from "react";
import type { Person } from "@/types";
import { Button, Dialog, Field, InlineError, Pill, cx, inputClass } from "./ui";
import { IconUsers } from "./ui/icons";

interface Props {
  personnel: Person[]; // aktif + pasif (yönetim listesi)
  onChanged: () => void;
}

// Personel ekleme / pasife alma penceresi.
// SİLME YOK: personel pasife alınır, böylece iş emirlerindeki FK kırılmaz ve
// geçmişte kimin ne yaptığı kaybolmaz.
export default function PersonnelAdmin({ personnel, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (fullName.trim() === "") return setError("Ad soyad girin");

    setBusy(true);
    try {
      const res = await fetch("/api/registry/personnel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: fullName.trim(), role: role.trim() || null }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Kişi eklenemedi");
      setFullName("");
      setRole("");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(person: Person) {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/registry/personnel", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: person.id, active: !person.active }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Güncellenemedi");
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)}>
        <IconUsers />
        Personeli yönet
      </Button>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          setError(null);
        }}
        title="Personel"
        description="Kurulum ve iş kayıtlarında “işi yapan” olarak seçilecek kişiler. Ayrılan personeli silmek yerine pasifleştirin; geçmiş kayıtlar korunur."
        width="max-w-lg"
      >
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3">
          <Field label="Ad soyad" required className="flex-[1_1_180px]">
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Görev" hint="İsteğe bağlı" className="flex-[1_1_140px]">
            <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Örn. tekniker" className={inputClass} />
          </Field>
          <Button type="submit" variant="primary" size="lg" disabled={busy}>
            {busy ? "Ekleniyor…" : "Ekle"}
          </Button>
        </form>
        {error && (
          <div className="mt-3">
            <InlineError>{error}</InlineError>
          </div>
        )}

        <h3 className="mb-1 mt-5 text-sm font-semibold text-muted">Kayıtlı personel</h3>
        {personnel.length === 0 ? (
          <p className="m-0 rounded-[10px] border border-dashed border-border p-4 text-center text-sm text-muted">
            Henüz personel yok.
          </p>
        ) : (
          <ul className="m-0 max-h-72 list-none overflow-y-auto p-0">
            {personnel.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-b-0">
                <span className={cx("min-w-0", !p.active && "text-muted line-through")}>
                  <span className="font-medium">{p.full_name}</span>
                  {p.role && <span className="text-sm text-muted"> · {p.role}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {!p.active && <Pill>Pasif</Pill>}
                  <Button size="sm" onClick={() => toggleActive(p)} disabled={busy}>
                    {p.active ? "Pasifleştir" : "Aktifleştir"}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
    </>
  );
}

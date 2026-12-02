"use client";

import { useState } from "react";
import type { Person, WorkOrderType } from "@/types";
import { Button, ConfirmDialog, Field, InlineError, inputClass, textareaClass } from "./ui";

interface Props {
  installationPointId: number;
  personnel: Person[]; // yalnızca aktifler
  onCreated: () => void;
}

// 'kurulum' burada yok: ilk kurulum kendi formundan açılır.
type FormType = Exclude<WorkOrderType, "kurulum">;

const TYPES: { value: FormType; label: string }[] = [
  { value: "ariza", label: "Arıza" },
  { value: "kontrol", label: "Kontrol" },
  { value: "onarim", label: "Onarım" },
  { value: "sayac_degisimi", label: "Sayaç değişimi" },
  { value: "esp32_degisimi", label: "ESP32 değişimi" },
  { value: "sokum", label: "Söküm" },
];

// Eşleşmeyi değiştiren tipler: gönderimden önce onay istenir.
const MUTATING: FormType[] = ["sayac_degisimi", "esp32_degisimi", "sokum"];

const CONFIRM_TEXT: Partial<Record<FormType, string>> = {
  sayac_degisimi: "Mevcut kurulum kapanır, aynı ESP32 ile yeni sayaç üzerinden yenisi açılır.",
  esp32_degisimi: "Mevcut kurulum kapanır, aynı sayaç yeni ESP32 ile eşleştirilir.",
  sokum: "Mevcut kurulum kapanır; yenisi açılmaz.",
};

function nowLocal(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export default function WorkOrderForm({ installationPointId, personnel, onCreated }: Props) {
  const [type, setType] = useState<FormType>("kontrol");
  const [performedById, setPerformedById] = useState("");
  const [performedAt, setPerformedAt] = useState(nowLocal);
  const [reason, setReason] = useState("");
  const [workDone, setWorkDone] = useState("");
  const [newSerial, setNewSerial] = useState("");
  const [newInitialIndex, setNewInitialIndex] = useState("");
  const [newSealNo, setNewSealNo] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [pulsePerUnit, setPulsePerUnit] = useState("");
  const [newMac, setNewMac] = useState("");
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const needsMeter = type === "sayac_degisimi";
  const needsMac = type === "esp32_degisimi";
  const needsConfirm = MUTATING.includes(type);

  function handleTypeChange(next: FormType) {
    setType(next);
    setConfirming(false);
    setError(null);
  }

  function buildPayload(): Record<string, unknown> | null {
    const fail = (m: string) => {
      setError(m);
      return null;
    };
    if (performedById === "") return fail("İşlemi yapan kişiyi seçin");
    if (performedAt === "") return fail("İşlem tarihini girin");
    if (needsMeter && newSerial.trim() === "") return fail("Yeni sayaç seri numarası girin");
    if (needsMac && newMac.trim() === "") return fail("Yeni ESP32 MAC adresi girin");

    const optionalNumber = (v: string, label: string): number | null | false => {
      if (v.trim() === "") return null;
      const n = Number(v.replace(",", "."));
      if (!Number.isFinite(n)) {
        setError(`${label} geçerli bir sayı olmalı`);
        return false;
      }
      return n;
    };

    const idx = optionalNumber(newInitialIndex, "Başlangıç endeksi");
    if (idx === false) return null;
    const ppu = optionalNumber(pulsePerUnit, "Darbe sabiti");
    if (ppu === false) return null;

    return {
      installation_point_id: installationPointId,
      type,
      performed_by_id: Number(performedById),
      performed_at: new Date(performedAt).toISOString(),
      reason: reason.trim() || null,
      work_done: workDone.trim() || null,
      ...(needsMeter
        ? {
            new_meter_serial: newSerial.trim(),
            new_initial_index: idx,
            new_seal_no: newSealNo.trim() || null,
            brand: brand.trim() || null,
            model: model.trim() || null,
            pulse_per_unit: ppu,
          }
        : {}),
      ...(needsMac ? { new_mac: newMac.trim() } : {}),
    };
  }

  async function send() {
    const payload = buildPayload();
    if (payload === null) {
      setConfirming(false);
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/registry/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "İş emri kaydedilemedi");
      setReason("");
      setWorkDone("");
      setNewSerial("");
      setNewInitialIndex("");
      setNewSealNo("");
      setBrand("");
      setModel("");
      setPulsePerUnit("");
      setNewMac("");
      setSaved(true);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setSending(false);
      setConfirming(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (buildPayload() === null) return;
    // Fiziksel eşleşmeyi değiştiren işlemlerde önce onay.
    if (needsConfirm) {
      setConfirming(true);
      return;
    }
    send();
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="flex flex-col gap-3.5 px-6 py-5">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <Field label="İşlem türü">
            <select value={type} onChange={(e) => handleTypeChange(e.target.value as FormType)} className={inputClass}>
              {TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="İşlemi yapan" required>
            <select value={performedById} onChange={(e) => setPerformedById(e.target.value)} className={inputClass}>
              <option value="">{personnel.length ? "Personel seçin…" : "Önce personel ekleyin"}</option>
              {personnel.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="İşlem tarihi" required>
            <input
              type="datetime-local"
              value={performedAt}
              onChange={(e) => setPerformedAt(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        {needsMeter && (
          <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-border bg-sunken/60 p-4 sm:grid-cols-3">
            <p className="m-0 text-sm font-semibold sm:col-span-3">Yeni sayaç — etiketinden okuyun</p>
            <Field label="Yeni sayaç seri no" required>
              <input value={newSerial} onChange={(e) => setNewSerial(e.target.value)} className={`${inputClass} font-mono`} />
            </Field>
            <Field label="Başlangıç endeksi">
              <input value={newInitialIndex} onChange={(e) => setNewInitialIndex(e.target.value)} inputMode="decimal" className={inputClass} />
            </Field>
            <Field label="Yeni mühür no">
              <input value={newSealNo} onChange={(e) => setNewSealNo(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Marka">
              <input value={brand} onChange={(e) => setBrand(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Model">
              <input value={model} onChange={(e) => setModel(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Darbe sabiti">
              <input value={pulsePerUnit} onChange={(e) => setPulsePerUnit(e.target.value)} inputMode="decimal" className={inputClass} />
            </Field>
          </div>
        )}

        {needsMac && (
          <Field label="Yeni ESP32 MAC" required>
            <input
              value={newMac}
              onChange={(e) => setNewMac(e.target.value)}
              placeholder="188B0E88947C veya 18:8B:0E:88:94:7C"
              className={`${inputClass} font-mono`}
            />
          </Field>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Neden">
            <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={textareaClass} />
          </Field>
          <Field label="Yapılan iş">
            <textarea rows={2} value={workDone} onChange={(e) => setWorkDone(e.target.value)} className={textareaClass} />
          </Field>
        </div>
        {error && <InlineError>{error}</InlineError>}
        {saved && !error && <p className="m-0 text-sm font-medium text-green">İş kaydı eklendi.</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-3 rounded-b-[14px] border-t border-border bg-sunken px-6 py-4">
        <Button type="submit" variant="primary" size="lg" className="px-[22px]" disabled={sending}>
          {sending ? "Kaydediliyor…" : "İş kaydını kaydet"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Sayaç–cihaz eşleşmesi değişecek"
        message={`${CONFIRM_TEXT[type] ?? ""} Bu işlem geri alınamaz.`}
        confirmLabel="Evet, kaydet"
        busyLabel="Kaydediliyor…"
        busy={sending}
        onConfirm={send}
        onCancel={() => setConfirming(false)}
      />
    </form>
  );
}

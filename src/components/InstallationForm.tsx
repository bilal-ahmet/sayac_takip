"use client";

import { useState } from "react";
import type { Person } from "@/types";
import { Button, Field, Fieldset, InlineError, inputClass, textareaClass } from "./ui";

interface Props {
  deviceId: string | null; // seçili cihaz; MAC alanını doldurur
  personnel: Person[]; // yalnızca aktifler
  onCreated: (deviceId: string) => void;
}

// datetime-local için "şimdi" (yerel saat, saniyesiz).
function nowLocal(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

interface FormState {
  facilityCode: string;
  address: string;
  meterLocation: string;
  serialNo: string;
  brand: string;
  model: string;
  pulsePerUnit: string;
  techLabel: string;
  initialIndex: string;
  sealNo: string;
  performedById: string;
  performedAt: string;
  notes: string;
}

function emptyForm(): FormState {
  return {
    facilityCode: "",
    address: "",
    meterLocation: "",
    serialNo: "",
    brand: "",
    model: "",
    pulsePerUnit: "",
    techLabel: "",
    initialIndex: "",
    sealNo: "",
    performedById: "",
    performedAt: nowLocal(),
    notes: "",
  };
}

// İlk kurulum kaydı. Montaj noktası + sayaç + cihaz eşleşmesini birlikte açar.
// Sonraki tüm değişiklikler iş emri formundan yapılır.
export default function InstallationForm({ deviceId, personnel, onCreated }: Props) {
  const [f, setF] = useState<FormState>(emptyForm);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mac = deviceId ?? "";

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((prev) => ({ ...prev, [k]: e.target.value }));

  // Girdileri doğrula → gövdeyi üret. Geçersizse setError + null.
  function buildPayload(): Record<string, unknown> | null {
    if (f.address.trim() === "") return fail("Açık adres girin");
    if (f.serialNo.trim() === "") return fail("Sayaç seri numarası girin");
    if (mac.trim() === "") return fail("ESP32 MAC adresi girin");
    if (f.performedById === "") return fail("Kurulumu yapan kişiyi seçin");
    if (f.performedAt === "") return fail("Kurulum tarihini girin");

    const optionalNumber = (v: string, label: string): number | null | false => {
      if (v.trim() === "") return null;
      const n = Number(v.replace(",", "."));
      if (!Number.isFinite(n)) {
        setError(`${label} geçerli bir sayı olmalı`);
        return false;
      }
      return n;
    };

    const idx = optionalNumber(f.initialIndex, "Başlangıç endeksi");
    if (idx === false) return null;
    const ppu = optionalNumber(f.pulsePerUnit, "Darbe sabiti");
    if (ppu === false) return null;

    return {
      facility_code: f.facilityCode.trim() || null,
      address: f.address.trim(),
      meter_location: f.meterLocation.trim() || null,
      serial_no: f.serialNo.trim(),
      brand: f.brand.trim() || null,
      model: f.model.trim() || null,
      pulse_per_unit: ppu,
      tech_label: f.techLabel.trim() || null,
      device_id: mac.trim(),
      initial_index: idx,
      seal_no: f.sealNo.trim() || null,
      performed_by_id: Number(f.performedById),
      performed_at: new Date(f.performedAt).toISOString(),
      notes: f.notes.trim() || null,
    };
  }

  function fail(msg: string): null {
    setError(msg);
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = buildPayload();
    if (payload === null) return;

    setSending(true);
    try {
      const res = await fetch("/api/registry/installations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Kurulum kaydedilemedi");
      onCreated(json.device_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bilinmeyen hata");
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-labelledby="kayit"
      className="min-w-0 flex-[999_1_600px] rounded-[14px] border border-border bg-surface"
    >
      <div className="border-b border-border px-6 py-5">
        <h2 id="kayit" className="m-0 text-lg font-semibold">Kurulum kaydı oluştur</h2>
        <p className="mt-1 text-sm text-muted">
          <strong className="text-text">{mac}</strong> için henüz kurulum kaydı yok. Yıldızlı (*) alanlar zorunludur.
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="flex flex-col gap-7 px-6 py-5">
          <Fieldset step={1} title="Montaj noktası">
            <div className="flex flex-wrap gap-3.5">
              <Field label="Tesisat ID" hint="İsteğe bağlı · faturadaki tesisat numarası" className="flex-[1_1_240px]">
                <input value={f.facilityCode} onChange={set("facilityCode")} className={inputClass} />
              </Field>
              <Field label="Sayacın konumu" hint="Bina içinde nerede?" className="flex-[1_1_240px]">
                <input
                  value={f.meterLocation}
                  onChange={set("meterLocation")}
                  placeholder="Örn. bodrum kat, giriş sağ duvar"
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="Açık adres" required>
              <textarea
                rows={2}
                value={f.address}
                onChange={set("address")}
                placeholder="Mahalle, cadde/sokak, bina no, ilçe / il"
                className={textareaClass}
              />
            </Field>
          </Fieldset>

          <Fieldset step={2} title="Sayaç bilgileri" note="sayacın etiketinden okuyun">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="Seri numarası" required>
                <input value={f.serialNo} onChange={set("serialNo")} placeholder="Örn. SN-2024-0031" className={`${inputClass} font-mono`} />
              </Field>
              <Field label="Mühür numarası">
                <input value={f.sealNo} onChange={set("sealNo")} className={inputClass} />
              </Field>
              <Field label="Marka">
                <input value={f.brand} onChange={set("brand")} className={inputClass} />
              </Field>
              <Field label="Model">
                <input value={f.model} onChange={set("model")} className={inputClass} />
              </Field>
              <Field label="Başlangıç endeksi" hint="Kurulum anında sayaçta yazan değer">
                <input
                  value={f.initialIndex}
                  onChange={set("initialIndex")}
                  inputMode="decimal"
                  placeholder="Örn. 863732"
                  className={inputClass}
                />
              </Field>
              <Field label="Darbe sabiti (imp/birim)" hint="Bir birim tüketimde kaç darbe üretildiği">
                <input
                  value={f.pulsePerUnit}
                  onChange={set("pulsePerUnit")}
                  inputMode="decimal"
                  placeholder="Etikette yazar, örn. 1"
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="Teknik etiket bilgileri" hint="Etikette yer alan diğer bilgiler (sınıf, Qn, üretim yılı vb.)">
              <textarea rows={2} value={f.techLabel} onChange={set("techLabel")} className={textareaClass} />
            </Field>
          </Fieldset>

          <Fieldset step={3} title="ESP32 cihazı ve kurulum">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Field label="MAC adresi" required hint="Seçili cihazdan otomatik dolduruldu">
                <input value={mac} readOnly className={`${inputClass.replace("bg-sunken", "bg-chip")} font-mono`} />
              </Field>
              <Field label="Kurulum tarihi" required hint="Varsayılan: şu an">
                <input type="datetime-local" value={f.performedAt} onChange={set("performedAt")} className={inputClass} />
              </Field>
              <Field label="Kurulumu yapan" required>
                <select value={f.performedById} onChange={set("performedById")} className={inputClass}>
                  <option value="">{personnel.length ? "Personel seçin…" : "Önce personel ekleyin"}</option>
                  {personnel.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                      {p.role ? ` · ${p.role}` : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Not">
                <input value={f.notes} onChange={set("notes")} placeholder="Örn. vana değiştirildi" className={inputClass} />
              </Field>
            </div>
          </Fieldset>
          {error && <InlineError>{error}</InlineError>}
        </div>
        <div className="flex flex-wrap justify-end gap-3 rounded-b-[14px] border-t border-border bg-sunken px-6 py-4">
          <Button
            size="lg"
            onClick={() => {
              setF(emptyForm());
              setError(null);
            }}
            disabled={sending}
          >
            Vazgeç
          </Button>
          <Button type="submit" variant="primary" size="lg" className="px-[22px]" disabled={sending}>
            {sending ? "Kaydediliyor…" : "Kurulumu kaydet"}
          </Button>
        </div>
      </form>
    </section>
  );
}

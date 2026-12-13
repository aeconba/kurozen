"use client";

import { useState, type FormEvent } from "react";
import { ApiError, apiPost, errorText } from "@/lib/api";
import { useDb } from "@/lib/client-store";
import { clearEmailProof, emailChoiceError, readEmailProof, type EmailProof } from "@/lib/email-proof";
import { readMyRecords } from "@/lib/my-records";
import { useCustomerMail } from "../email-opt-in";
import { Button } from "../ui/button";
import { Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { useTurnstile } from "../ui/turnstile";

/**
 * Hesabım's "E-posta bildirimleri": the address this browser confirmed, with a way to add it to every offer and
 * part request shown here, or to stop all mails to it. Without a confirmed address, a verification link can be asked
 * for. Only in the server build, and only while customer e-mail is on.
 */
export const EmailPanel = () => {
  const on = useCustomerMail();
  const db = useDb();
  const toast = useToast();
  const captcha = useTurnstile();
  const [proof, setProof] = useState<EmailProof | null>(() => (typeof window === "undefined" ? null : readEmailProof()));
  const [address, setAddress] = useState("");
  const [addressError, setAddressError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!on) return null;

  const keys = readMyRecords();
  const items = [
    ...(db?.offers ?? []).map((offer) => ({ kind: "offer", id: offer.id, key: keys.offers[offer.id] ?? "" })),
    ...(db?.requests ?? []).map((request) => ({
      kind: "request",
      id: request.id,
      key: keys.requests.find((item) => item.request.id === request.id)?.key ?? "",
    })),
  ];

  const act = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (failure) {
      // A proof the server no longer knows is of no use here; ask for a fresh verification instead.
      if (failure instanceof ApiError && failure.status === 403) {
        clearEmailProof();
        setProof(null);
      }
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const link = () =>
    act(async () => {
      if (!proof) return;
      const { linked } = await apiPost<{ linked: number }>("contacts/link", { email: proof.email, proof: proof.proof, items });
      toast(`Adresin ${linked} kayda bağlandı`);
    });

  const stop = () =>
    act(async () => {
      if (!proof) return;
      await apiPost("contacts/unsubscribe", { email: proof.email, proof: proof.proof });
      clearEmailProof();
      setProof(null);
      toast("E-posta bildirimleri durduruldu");
    });

  const start = (event: FormEvent) => {
    event.preventDefault();
    const problem = emailChoiceError({ wanted: true, email: address });
    setAddressError(problem);
    if (problem) return;
    void act(async () => {
      try {
        const turnstile = await captcha.token();
        await apiPost("contacts/start", { email: address.trim(), turnstile });
        setPending(true);
      } finally {
        captcha.reset();
      }
    });
  };

  return (
    <section aria-labelledby="eposta-baslik" className="rounded-2xl border border-line p-5 sm:p-6">
      <h2 id="eposta-baslik" className="eyebrow">
        E-posta bildirimleri
      </h2>
      {error && (
        <Notice tone="danger" live className="mt-4">
          {error}
        </Notice>
      )}
      {proof ? (
        <div className="mt-4 flex flex-col gap-4">
          <div className="min-w-0">
            <p className="text-xs text-subtle">Bu tarayıcıda doğrulanan adres</p>
            <p className="truncate font-semibold">{proof.email}</p>
          </div>
          <p className="text-[13px] leading-relaxed text-muted">
            Bağladığın teklif ve taleplerin gelişmeleri bu adrese de gelir. Buradaki bütün kayıtlarını tek seferde
            bağlayabilirsin.
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="secondary" disabled={busy || items.length === 0} onClick={() => void link()}>
              Kayıtlarıma bağla
            </Button>
            {items.length === 0 && <p className="text-xs text-subtle">Bağlanacak teklif ya da talebin yok.</p>}
            <Button variant="ghost" disabled={busy} onClick={() => void stop()}>
              Bildirimleri durdur
            </Button>
          </div>
        </div>
      ) : pending ? (
        <Notice tone="ok" title="Doğrulama bağlantısı gönderdik" className="mt-4">
          E-postandaki bağlantıyı bu tarayıcıda açınca adresin burada görünür. E-posta gelmezse gereksiz klasörüne bak.
        </Notice>
      ) : (
        <form noValidate onSubmit={start} className="mt-4 flex flex-col gap-4">
          <p className="text-[13px] leading-relaxed text-muted">
            İsteğe bağlı. Adresini doğrularsan tekliflerinin ve taleplerinin gelişmelerini e-postayla da alabilirsin.
          </p>
          <Field label="E-posta adresin" error={addressError}>
            {(props) => (
              <input
                {...props}
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={190}
                value={address}
                onChange={(event) => {
                  setAddress(event.target.value);
                  if (addressError) setAddressError(emailChoiceError({ wanted: true, email: event.target.value }));
                }}
                onBlur={() => address && setAddressError(emailChoiceError({ wanted: true, email: address }))}
                className={inputClass(Boolean(addressError))}
              />
            )}
          </Field>
          {captcha.widget}
          <Button type="submit" variant="secondary" disabled={busy}>
            Doğrulama bağlantısı gönder
          </Button>
        </form>
      )}
    </section>
  );
};

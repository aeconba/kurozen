"use client";

import { CheckCircle2, MailCheck, MailX } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { saveEmailProof } from "@/lib/email-proof";
import { Button, ButtonLink } from "./ui/button";
import { Notice } from "./ui/states";

type Mode = { kind: "confirm"; token: string } | { kind: "unsubscribe"; code: string } | { kind: "none" };

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto flex max-w-xl flex-col items-start gap-5 rounded-2xl border border-line p-6 sm:p-8">{children}</div>
);

/**
 * The page behind the links in customer e-mails: /e-posta/?t=… verifies an address, /e-posta/?iptal=… stops all
 * mails to it. Both wait for a button press, because mail scanners open links on their own and would otherwise use
 * up the single-use link or unsubscribe the reader. The code leaves the address bar as soon as the page has it.
 */
export const EmailConfirm = () => {
  const params = useSearchParams();
  const [mode] = useState<Mode>(() => {
    const token = params.get("t");
    if (token) return { kind: "confirm", token };
    const code = params.get("iptal");
    if (code) return { kind: "unsubscribe", code };
    return { kind: "none" };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (mode.kind !== "none") window.history.replaceState(null, "", window.location.pathname);
  }, [mode.kind]);

  const run = async () => {
    if (busy || mode.kind === "none") return;
    setBusy(true);
    setError(null);
    try {
      if (mode.kind === "confirm") {
        const { email, proof } = await apiPost<{ email: string; proof: string }>("contacts/confirm", { t: mode.token });
        saveEmailProof(email, proof);
        setDone(email);
      } else {
        await apiPost("contacts/unsubscribe", { iptal: mode.code });
        setDone("ok");
      }
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  if (!serverMode) {
    return (
      <Card>
        <h1 className="font-display text-2xl font-bold">E-posta bildirimleri</h1>
        <Notice tone="warn" title="Demo sürüm">
          Bu demo sürümde e-posta gönderilmez; doğrulama ve iptal bağlantıları yalnızca sitenin sunucu sürümünde çalışır.
        </Notice>
        <ButtonLink href="/">Ana sayfaya dön</ButtonLink>
      </Card>
    );
  }

  if (mode.kind === "none") {
    return (
      <Card>
        <h1 className="font-display text-2xl font-bold">Bağlantı eksik</h1>
        <p className="text-sm leading-relaxed text-muted">
          Bu sayfa e-postadaki bağlantıyla açılır. Bağlantıyı e-postadan kopyaladıysan tamamını yapıştırdığından emin ol.
        </p>
        <ButtonLink href="/">Ana sayfaya dön</ButtonLink>
      </Card>
    );
  }

  if (done && mode.kind === "confirm") {
    return (
      <Card>
        <CheckCircle2 className="size-8 text-ok" aria-hidden />
        <div role="status">
          <h1 className="font-display text-2xl font-bold">E-posta adresin doğrulandı</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Onayladığın kaydın gelişmeleri <span className="font-semibold text-fg">{done}</span> adresine de gelecek. Bu
            tarayıcıdan bırakacağın yeni formlarda adresin hazır gelir ve yeniden doğrulama gerekmez.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/hesabim/">Hesabım</ButtonLink>
          <ButtonLink href="/ilanlar/" variant="secondary">
            İlanlara göz at
          </ButtonLink>
        </div>
      </Card>
    );
  }

  if (done) {
    return (
      <Card>
        <MailX className="size-8 text-muted" aria-hidden />
        <div role="status">
          <h1 className="font-display text-2xl font-bold">Bu adrese artık bildirim göndermeyeceğiz</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Bildirimler durduruldu. İleride bir forma adresini yeniden eklersen, o kayıtla ilgili bildirimler tekrar başlar.
          </p>
        </div>
        <ButtonLink href="/">Ana sayfaya dön</ButtonLink>
      </Card>
    );
  }

  const confirm = mode.kind === "confirm";
  return (
    <Card>
      {confirm ? <MailCheck className="size-8 text-fg" aria-hidden /> : <MailX className="size-8 text-fg" aria-hidden />}
      <div>
        <h1 className="font-display text-2xl font-bold">{confirm ? "E-posta adresini doğrula" : "E-posta bildirimlerini durdur"}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {confirm
            ? "Kaydınla ilgili gelişmelerin bu adrese de gelmesi için doğrula. Bu isteği sen yapmadıysan sayfayı kapatman yeterli; adrese bildirim gönderilmez."
            : "Bu adrese giden bütün Kurozen Gear bildirimleri durur. Tekliflerin ve taleplerin etkilenmez."}
        </p>
      </div>
      {error && (
        <Notice tone="danger" live className="w-full">
          {error}
        </Notice>
      )}
      <Button onClick={() => void run()} disabled={busy}>
        {busy ? "Bekle…" : confirm ? "Adresimi doğrula" : "Bildirimleri durdur"}
      </Button>
    </Card>
  );
};

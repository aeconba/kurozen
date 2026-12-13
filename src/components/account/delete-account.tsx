"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, apiPost } from "@/lib/api";
import { clearDemoSession } from "@/lib/sign-out";
import { runAuthTransition } from "@/lib/splash";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";

/** Seconds to read what goes before the code can be asked for. */
const WAIT_SECONDS = 10;

type DeleteAnswer = { result: "deleted" | "none" | "expired" | "locked" | "wrong"; attemptsLeft?: number };

const failure = (answer: DeleteAnswer) => {
  if (answer.result === "wrong") return `Kod hatalı. ${answer.attemptsLeft ?? 0} deneme hakkın kaldı.`;
  if (answer.result === "expired") return "Kodun süresi doldu. Pencereyi kapatıp yeni kod iste.";
  if (answer.result === "locked") return "Çok fazla hatalı deneme. Pencereyi kapatıp yeni kod iste.";
  return "Geçerli bir silme kodu yok. Pencereyi kapatıp yeni kod iste.";
};

const DeleteDialog = ({ email, onClose }: { email: string; onClose: () => void }) => {
  const router = useRouter();
  const toast = useToast();
  const [left, setLeft] = useState(WAIT_SECONDS);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);

  const sendCode = () => {
    setBusy(true);
    setError(undefined);
    apiPost("customer/delete-code")
      .then(() => setSent(true))
      .catch((reason) => setError(reason instanceof ApiError ? reason.message : "Kod gönderilemedi. Bağlantını kontrol edip tekrar dene."))
      .finally(() => setBusy(false));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Kod 6 haneli olmalı.");
      return;
    }
    setBusy(true);
    setError(undefined);
    apiPost<DeleteAnswer>("customer/delete", { code })
      .then((answer) => {
        if (answer.result !== "deleted") {
          setError(failure(answer));
          setBusy(false);
          return;
        }
        void runAuthTransition("Hesabın siliniyor", () => {
          clearDemoSession();
          router.push("/");
          toast("Hesabın silindi");
        });
      })
      .catch((reason) => {
        setError(reason instanceof ApiError ? reason.message : "Silinemedi. Bağlantını kontrol edip tekrar dene.");
        setBusy(false);
      });
  };

  return (
    <Dialog open onClose={busy ? () => undefined : onClose} title="Hesabını kalıcı olarak sil" size="sm">
      <div className="flex flex-col gap-4 text-sm leading-relaxed">
        <p>
          Hesabın silindiğinde adın, e-posta adresin ve telefon numaran silinir; bütün oturumların kapanır ve fiyat
          alarmların kaldırılır. Bu işlem geri alınamaz.
        </p>
        <p className="text-muted">
          Gönderdiğin teklifler ve talepler işlem geçmişi için kayıtlarda kalır, ama artık adın ve numaran olmadan.
          Aynı adresle istediğin zaman yeniden kayıt olabilirsin.
        </p>
        {!sent ? (
          <Button variant="danger" disabled={left > 0 || busy} onClick={sendCode} aria-live="polite">
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {left > 0 ? `Silme kodunu gönder (${left})` : "Silme kodunu gönder"}
          </Button>
        ) : (
          <form noValidate onSubmit={submit} className="flex flex-col gap-4">
            <Notice tone="info">{email} adresine 6 haneli bir silme kodu gönderdik.</Notice>
            <Field label="Silme kodu">
              {(props) => (
                <input
                  {...props}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
                  className={inputClass(Boolean(error), "tabular-nums tracking-[0.3em]")}
                />
              )}
            </Field>
            <Button type="submit" variant="danger" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Hesabımı sil
            </Button>
          </form>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          Vazgeç
        </Button>
      </div>
    </Dialog>
  );
};

/** Live site only: deleting needs a code mailed to the account's address. */
export const DeleteAccount = ({ email }: { email: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" className="mt-2 w-full border-danger/40 text-danger hover:border-danger hover:bg-danger/10" onClick={() => setOpen(true)}>
        <Trash2 className="size-4" aria-hidden />
        Hesabımı kalıcı olarak sil
      </Button>
      {open && <DeleteDialog email={email} onClose={() => setOpen(false)} />}
    </>
  );
};

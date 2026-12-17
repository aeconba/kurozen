"use client";

import { CheckCircle2, MailX } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiPost, errorText, serverMode } from "@/lib/api";
import { Button, ButtonLink } from "../ui/button";
import { Notice } from "../ui/states";

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto flex max-w-xl flex-col items-start gap-5 rounded-2xl border border-line p-6 sm:p-8">{children}</div>
);

/**
 * /bulten/?iptal=…: the stop link in blog newsletter mails. It waits for one button press, because mail scanners open
 * links on their own. (Mail apps' own "unsubscribe" button posts straight to the server and needs no page.)
 */
export const NewsletterLeave = () => {
  const params = useSearchParams();
  const [code] = useState(() => params.get("iptal"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (code) window.history.replaceState(null, "", window.location.pathname);
  }, [code]);

  if (!serverMode) {
    return (
      <Card>
        <h1 className="font-display text-2xl font-bold">Blog Bülteni</h1>
        <Notice tone="warn" title="Demo sürüm">
          Bu demo sürümde e-posta gönderilmez; bülten yalnızca sitenin sunucu sürümünde çalışır.
        </Notice>
        <ButtonLink href="/blog/">Bloga Dön</ButtonLink>
      </Card>
    );
  }

  if (!code) {
    return (
      <Card>
        <h1 className="font-display text-2xl font-bold">Bağlantı Eksik</h1>
        <p className="text-sm leading-relaxed text-muted">
          Bu sayfa bülten e-postasındaki bağlantıyla açılır. Hesabına giriş yapıp Hesabım sayfasından da bülteni kapatabilirsin.
        </p>
        <ButtonLink href="/hesabim/">Hesabıma Git</ButtonLink>
      </Card>
    );
  }

  if (done) {
    return (
      <Card>
        <CheckCircle2 className="size-8 text-ok" aria-hidden />
        <h1 className="font-display text-2xl font-bold">Bültenden Çıktın</h1>
        <p className="text-sm leading-relaxed text-muted">
          Yeni yazı e-postaları artık gelmeyecek. Tekliflerin ve taleplerinle ilgili bildirimler bundan etkilenmez; onları Hesabım sayfasından
          yönetebilirsin.
        </p>
        <ButtonLink href="/blog/" variant="secondary">
          Bloga Dön
        </ButtonLink>
      </Card>
    );
  }

  return (
    <Card>
      <MailX className="size-8" aria-hidden />
      <h1 className="font-display text-2xl font-bold">Blog Bülteninden Çık</h1>
      <p className="text-sm leading-relaxed text-muted">Yeni blog yazısı e-postaları durur. İstersen daha sonra Hesabım sayfasından yeniden açabilirsin.</p>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setError(null);
          apiPost("blog/unsubscribe", { iptal: code })
            .then(() => setDone(true))
            .catch((failure) => setError(errorText(failure)))
            .finally(() => setBusy(false));
        }}
      >
        Bültenden Çık
      </Button>
    </Card>
  );
};

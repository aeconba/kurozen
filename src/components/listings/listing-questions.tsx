"use client";

import { MessageCircleQuestion } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { apiGet, apiPost, errorText } from "@/lib/api";
import { useSession } from "@/lib/client-store";
import { formatDate } from "@/lib/labels";
import { QUESTION_MAX, questionError, sortQuestions, type MyQuestion, type PublicQuestion } from "@/lib/questions";
import { useAccountsEnabled } from "@/lib/server-config";
import { Button, ButtonLink } from "../ui/button";
import { LoadingBlock, Notice } from "../ui/states";

type Props = { listingId: string; title: string; open: boolean };

/**
 * Soru-Cevap: answered questions without names, the member's own ones while they wait, and the form. Only members ask
 * (open: the listing is on sale); anyone reads.
 */
export const ListingQuestions = ({ listingId, title, open }: Props) => {
  const [data, setData] = useState<{ questions: PublicQuestion[]; mine: MyQuestion[] } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    apiGet<{ questions: PublicQuestion[]; mine: MyQuestion[] }>("questions/list", { listing: listingId })
      .then((found) => live && setData(found))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [listingId]);

  if (failed) return null;
  const answered = data ? sortQuestions(data.questions) : [];
  const waiting = data?.mine.filter((question) => question.answer === "" && !question.hidden) ?? [];

  return (
    <section aria-labelledby="sorular">
      <h2 id="sorular" className="scroll-mt-32 font-display text-xl font-bold tracking-tight">
        Soru-Cevap {answered.length > 0 && <span className="text-muted tabular-nums">({answered.length})</span>}
      </h2>
      <p className="mt-1 text-sm text-muted">Yanıtladığımız sorular burada adsız görünür. Soruyu soran yanıtı e-postayla da alır.</p>
      {!data ? (
        <div className="mt-4">
          <LoadingBlock label="Sorular yükleniyor" rows={2} />
        </div>
      ) : (
        <>
          {answered.length > 0 && (
            <ul className="mt-4 flex flex-col divide-y divide-line border-y border-line" data-testid="soru-listesi">
              {answered.map((question) => (
                <li key={question.id} className="py-4">
                  <p className="flex gap-3 text-[15px] font-semibold leading-relaxed">
                    <span className="mt-0.5 font-display text-xs font-bold tracking-wider text-subtle" aria-hidden>
                      S
                    </span>
                    <span className="min-w-0">
                      <span className="sr-only">Soru: </span>
                      {question.text}
                      {question.faq && (
                        <span className="ml-2 inline-block rounded-full border border-line px-2 py-0.5 align-middle text-[10px] font-semibold tracking-wider text-muted uppercase">
                          Sık sorulan
                        </span>
                      )}
                    </span>
                  </p>
                  <div className="mt-2 flex gap-3 text-[15px] leading-relaxed text-muted">
                    <span className="mt-0.5 font-display text-xs font-bold tracking-wider text-fg" aria-hidden>
                      C
                    </span>
                    <div className="min-w-0">
                      <p className="whitespace-pre-line">
                        <span className="sr-only">Yanıt: </span>
                        {question.answer}
                      </p>
                      <p className="mt-1 text-xs text-subtle">Kurozen Gear · {formatDate(question.answeredAt)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {waiting.length > 0 && (
            <div className="mt-4 rounded-xl border border-line p-4">
              <p className="text-sm font-semibold">Yanıt bekleyen soruların</p>
              <ul className="mt-2 flex flex-col gap-2">
                {waiting.map((question) => (
                  <li key={question.id} className="text-sm text-muted">
                    {question.text}
                    <span className="ml-2 rounded-full border border-line-strong px-2 py-0.5 text-xs whitespace-nowrap">Yanıt bekliyor</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-subtle">Yalnızca sen görüyorsun. Yanıtlayınca ilanda görünür ve sana e-posta gelir.</p>
            </div>
          )}
          {answered.length === 0 && waiting.length === 0 && (
            <p className="mt-4 flex items-center gap-2 text-sm text-muted">
              <MessageCircleQuestion className="size-4 shrink-0" aria-hidden />
              Bu ilana henüz soru sorulmadı.
            </p>
          )}
          {open && (
            <AskForm
              listingId={listingId}
              title={title}
              onSent={(question) => setData((current) => (current ? { ...current, mine: [question, ...current.mine] } : current))}
            />
          )}
        </>
      )}
    </section>
  );
};

const AskForm = ({ listingId, title, onSent }: { listingId: string; title: string; onSent: (question: MyQuestion) => void }) => {
  const { session, ready } = useSession();
  const accounts = useAccountsEnabled();
  const pathname = usePathname();
  const params = useSearchParams();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const here = `${pathname}${params.size ? `?${params}` : ""}#sorular`;

  if (!ready || !accounts) return null;
  if (!session) {
    return (
      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-dashed border-line-strong p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted">Bu ilanla ilgili sorunu sormak için Kurozen hesabınla giriş yap.</p>
        <div className="flex shrink-0 gap-2">
          <ButtonLink size="sm" href={`/giris/?sonra=${encodeURIComponent(here)}`}>
            Giriş Yap
          </ButtonLink>
          <ButtonLink size="sm" variant="secondary" href={`/kayit/?sonra=${encodeURIComponent(here)}`}>
            Hesap Oluştur
          </ButtonLink>
        </div>
      </div>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = questionError(text);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiPost<{ question: MyQuestion }>("questions/ask", { listingId, text: text.trim() });
      onSent(result.question);
      setText("");
      setSent(true);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 flex flex-col gap-3" noValidate>
      <label htmlFor="soru" className="text-sm font-semibold">
        Bu ilan hakkında sor
      </label>
      <textarea
        id="soru"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setSent(false);
          setError(null);
        }}
        maxLength={QUESTION_MAX}
        rows={3}
        aria-describedby="soru-ipucu"
        aria-invalid={error ? true : undefined}
        className="w-full rounded-lg border border-line bg-canvas px-3.5 py-3 text-[15px] leading-relaxed outline-none transition-colors focus:border-fg"
        placeholder={`Örneğin: ${title.length > 40 ? "bu ürünün" : `“${title}”`} garantisi devam ediyor mu?`}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p id="soru-ipucu" className="text-xs text-subtle">
          Adın gösterilmez. Bağlantı, telefon ve e-posta yazma. {text.length}/{QUESTION_MAX}
        </p>
        <Button type="submit" disabled={busy}>
          {busy ? "Gönderiliyor…" : "Soruyu Gönder"}
        </Button>
      </div>
      {error && (
        <Notice tone="danger" live>
          {error}
        </Notice>
      )}
      {sent && (
        <Notice tone="ok" live>
          Sorun bize ulaştı. Yanıtlayınca ilanda görünür ve sana e-posta gelir; Hesabım &gt; Sorularım&apos;dan da takip edebilirsin.
        </Notice>
      )}
    </form>
  );
};


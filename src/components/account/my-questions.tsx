"use client";

import { MessageCircleQuestion } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiGet, serverMode } from "@/lib/api";
import { formatDate } from "@/lib/labels";
import type { MyQuestion } from "@/lib/questions";

/** Hesabım: the member's questions on listings, with the shop's answer once it is up. */
export const MyQuestions = () => {
  const [questions, setQuestions] = useState<MyQuestion[] | null>(null);

  useEffect(() => {
    if (!serverMode) return;
    let alive = true;
    apiGet<{ questions: MyQuestion[] }>("questions/mine")
      .then((result) => alive && setQuestions(result.questions))
      .catch(() => alive && setQuestions([]));
    return () => {
      alive = false;
    };
  }, []);

  if (!serverMode || questions === null) return null;
  const waiting = questions.filter((question) => question.answer === "").length;

  return (
    <section id="sorularim" aria-labelledby="sorularim-baslik" className="scroll-mt-32">
      <h2 id="sorularim-baslik" className="font-display text-2xl font-bold">
        Sorularım
      </h2>
      <p className="mt-1 text-sm text-muted">
        İlanlara sorduğun sorular. Yanıtladığımızda ilanda adın olmadan görünür ve sana e-posta gelir.
        {waiting > 0 && ` ${waiting} sorun yanıt bekliyor.`}
      </p>
      {questions.length === 0 ? (
        <p className="mt-5 flex items-center gap-2 rounded-xl border border-dashed border-line-strong p-5 text-sm text-muted">
          <MessageCircleQuestion className="size-4 shrink-0" aria-hidden />
          Henüz soru sormadın. İlan sayfalarının Soru-Cevap bölümünden sorabilirsin.
        </p>
      ) : (
        <ul className="mt-5 flex flex-col gap-3">
          {questions.map((question) => (
            <li key={question.id} className="rounded-xl border border-line p-4" data-my-question={question.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/ilan/?id=${encodeURIComponent(question.listingId)}#sorular`} className="text-sm font-semibold underline-offset-4 hover:underline">
                  {question.listingTitle}
                </Link>
                <span className="text-xs text-subtle">{formatDate(question.createdAt)}</span>
              </div>
              <p className="mt-2 text-[15px] leading-relaxed">{question.text}</p>
              {question.answer ? (
                <div className="mt-3 rounded-lg bg-raised p-3 text-sm leading-relaxed">
                  <p className="text-xs font-semibold text-muted">
                    Yanıtımız{question.answeredAt ? ` · ${formatDate(question.answeredAt)}` : ""}
                    {question.hidden && " · ilanda gösterilmiyor"}
                  </p>
                  <p className="mt-1 whitespace-pre-line">{question.answer}</p>
                </div>
              ) : (
                <p className="mt-2 text-xs font-semibold text-warn">{question.hidden ? "Bu soru yayımlanmayacak." : "Yanıt bekliyor"}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

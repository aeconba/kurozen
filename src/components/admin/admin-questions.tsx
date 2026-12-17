"use client";

import { MessageCircleQuestion, Plus, ServerOff, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { refreshUnread } from "@/lib/admin-unread";
import { apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { useDb } from "@/lib/client-store";
import { ANSWER_MAX, QUESTION_MAX, type AdminQuestion } from "@/lib/questions";
import { Badge } from "../ui/badge";
import { Button, IconButton } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { FilterTabs, RelativeTime } from "./admin-ui";

type Filter = "bekliyor" | "yanitlandi" | "gizli";
const filterOf = (question: AdminQuestion): Filter => (question.hidden ? "gizli" : question.answer === "" ? "bekliyor" : "yanitlandi");
const filterLabel: Record<Filter, string> = { bekliyor: "Yanıt bekleyen", yanitlandi: "Yanıtlanan", gizli: "Gizli" };

/**
 * İlan soruları: members ask on a listing, the answer appears there without their name and they hear by e-mail.
 * The question's words are the member's and never change; the answer can be edited, the pair hidden or deleted.
 */
export const AdminQuestions = () => {
  const toast = useToast();
  const [questions, setQuestions] = useState<AdminQuestion[]>();
  const [filter, setFilter] = useState<Filter>("bekliyor");
  const [error, setError] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<AdminQuestion | null>(null);

  useEffect(() => {
    if (!serverMode) return;
    apiGet<{ questions: AdminQuestion[] }>("admin/questions")
      .then(({ questions: found }) => setQuestions(found))
      .catch((reason) => setError(errorText(reason)));
  }, []);

  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="İlan Soruları" />
        <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
          Sorular üye hesaplarıyla sorulur; kurozen.tr üzerindeki PHP ve MySQL kurulumu ile çalışır.
        </EmptyState>
      </>
    );
  }

  const replace = (saved: AdminQuestion) => {
    setQuestions((current) => {
      const list = current ?? [];
      return list.some((item) => item.id === saved.id) ? list.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...list];
    });
    void refreshUnread();
  };

  const remove = async () => {
    if (!removing) return;
    try {
      await apiPost("admin/question-delete", { id: removing.id });
      setQuestions((current) => current?.filter((item) => item.id !== removing.id));
      toast("Soru silindi");
      void refreshUnread();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setRemoving(null);
    }
  };

  const count = (value: Filter) => questions?.filter((question) => filterOf(question) === value).length ?? 0;
  const shown = questions?.filter((question) => filterOf(question) === filter) ?? [];

  return (
    <>
      <AdminPageHeader
        title="İlan Soruları"
        description="Üyelerin ilanlara sorduğu sorular. Yanıtladığın soru ilan sayfasında soranın adı olmadan görünür ve üyeye bir kez e-posta gider."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" aria-hidden />
            Sık Soru Ekle
          </Button>
        }
      />
      <Notice tone="info" className="mb-4">
        Yanıtlar herkese açık: fiyat pazarlığı, kişisel bilgi ya da başka bir ilanın ayrıntısını yanıta yazma. Soruyu değiştiremezsin; uygunsuzsa
        gizle ya da sil.
      </Notice>
      {error && (
        <Notice tone="danger" className="mb-4" live>
          {error}
        </Notice>
      )}
      {!questions ? (
        <LoadingBlock label="Sorular yükleniyor" />
      ) : (
        <div className="flex flex-col gap-4">
          <FilterTabs
            label="Soru durumu"
            value={filter}
            onChange={setFilter}
            options={(["bekliyor", "yanitlandi", "gizli"] as const).map((value) => ({ value, label: filterLabel[value], count: count(value) }))}
          />
          {shown.length === 0 ? (
            <EmptyState icon={MessageCircleQuestion} title={filter === "bekliyor" ? "Yanıt bekleyen soru yok" : "Bu listede soru yok"}>
              Üyeler ilan sayfasındaki Soru-Cevap bölümünden soru sorar; yeni soru gelince e-posta alırsın.
            </EmptyState>
          ) : (
            shown.map((question) => <QuestionCard key={question.id} question={question} onSaved={replace} onDelete={() => setRemoving(question)} />)
          )}
        </div>
      )}

      <AddFaqDialog open={adding} onClose={() => setAdding(false)} onSaved={(saved) => {
        replace(saved);
        setFilter("yanitlandi");
        toast("Sık soru ilana eklendi");
      }} />

      <Dialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title="Soruyu Sil"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRemoving(null)}>
              Vazgeç
            </Button>
            <Button variant="danger" onClick={remove}>
              Soruyu Sil
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted">
          “{removing?.text}” kalıcı olarak silinir; yanıtı da ilandan kalkar. Yalnızca gizlemek istiyorsan Gizle&apos;yi kullan.
        </p>
      </Dialog>
    </>
  );
};

const QuestionCard = ({ question, onSaved, onDelete }: { question: AdminQuestion; onSaved: (saved: AdminQuestion) => void; onDelete: () => void }) => {
  const toast = useToast();
  const [answer, setAnswer] = useState(question.answer);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = answer.trim() !== question.answer;
  const id = `yanit-${question.id}`;

  const save = async (hidden: boolean, message: string) => {
    if (!hidden && answer.trim().length < 2) {
      setError("Yanıtı yaz.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiPost<{ question: AdminQuestion }>("admin/question", { id: question.id, answer: answer.trim(), hidden });
      onSaved(result.question);
      toast(message);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  const status = filterOf(question);
  return (
    <article className="rounded-xl border border-line bg-canvas p-5" data-question={question.id}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/ilan/?id=${encodeURIComponent(question.listingId)}#sorular`} className="text-sm font-semibold hover:underline">
            {question.listingTitle}
          </Link>
          <p className="text-xs text-subtle">
            {question.faq ? "Sık soru (senin eklediğin)" : question.name} · <RelativeTime iso={question.createdAt} />
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={status === "bekliyor" ? "warn" : status === "yanitlandi" ? "ok" : "outline"}>{filterLabel[status]}</Badge>
          <IconButton label="Soruyu sil" onClick={onDelete} className="size-8">
            <Trash2 className="size-4" aria-hidden />
          </IconButton>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed font-medium">{question.text}</p>
      <label htmlFor={id} className="mt-4 block text-xs font-semibold text-muted">
        Yanıtın
      </label>
      <textarea
        id={id}
        value={answer}
        onChange={(event) => {
          setAnswer(event.target.value);
          setError(null);
        }}
        maxLength={ANSWER_MAX}
        rows={3}
        className={`${inputClass(Boolean(error))} mt-1 h-auto py-2.5 leading-relaxed`}
        placeholder="Kısa ve net yaz; ilan sayfasında herkes görecek."
      />
      {error && (
        <Notice tone="danger" className="mt-2" live>
          {error}
        </Notice>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-subtle">
          {answer.length}/{ANSWER_MAX}
          {question.answeredAt && ` · Yanıtlandı: ${new Date(question.answeredAt).toLocaleDateString("tr-TR")}`}
        </p>
        <div className="flex flex-wrap gap-2">
          {question.hidden ? (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => save(false, question.answer === "" && answer.trim() !== "" ? "Yanıt yayımlandı" : "Soru yeniden görünür")}>
              Yayına Al
            </Button>
          ) : (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => save(true, "Soru gizlendi")}>
              Gizle
            </Button>
          )}
          {!question.hidden && (
            <Button size="sm" disabled={busy || (!changed && question.answer !== "")} onClick={() => save(false, question.answer === "" ? "Yanıt yayımlandı, üyeye e-posta gidiyor" : "Yanıt güncellendi")}>
              {question.answer === "" ? "Yanıtla ve Yayımla" : "Yanıtı Güncelle"}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
};

const AddFaqDialog = ({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (saved: AdminQuestion) => void }) => {
  const db = useDb();
  const listings = (db?.listings ?? []).filter((listing) => listing.status === "yayinda" || listing.status === "rezerve");
  const [listingId, setListingId] = useState("");
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setListingId("");
    setText("");
    setAnswer("");
    setError(null);
  }, [open]);

  const save = async () => {
    if (!listingId || text.trim().length < 5 || answer.trim().length < 2) {
      setError("İlanı seç, soruyu ve yanıtı yaz.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await apiPost<{ question: AdminQuestion }>("admin/question-add", { listingId, text: text.trim(), answer: answer.trim() });
      onSaved(result.question);
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Sık Soru Ekle"
      description="Alıcıların sık sorduğu bir soruyu yanıtıyla ilana ekle; Soru-Cevap'ın en üstünde görünür."
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Vazgeç
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? "Ekleniyor…" : "Soruyu Ekle"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="İlan">
          {(props) => (
            <select {...props} value={listingId} onChange={(event) => setListingId(event.target.value)} className={inputClass(false)}>
              <option value="">İlan seç</option>
              {listings.map((listing) => (
                <option key={listing.id} value={listing.id}>
                  {listing.title}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Soru">
          {(props) => <input {...props} value={text} maxLength={QUESTION_MAX} onChange={(event) => setText(event.target.value)} className={inputClass(false)} placeholder="Örneğin: Kargo var mı?" />}
        </Field>
        <Field label="Yanıt">
          {(props) => (
            <textarea {...props} value={answer} maxLength={ANSWER_MAX} rows={3} onChange={(event) => setAnswer(event.target.value)} className={`${inputClass(false)} h-auto py-2.5`} />
          )}
        </Field>
        {error && (
          <Notice tone="danger" live>
            {error}
          </Notice>
        )}
      </div>
    </Dialog>
  );
};

"use client";

import { ServerOff, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { issueOpen, issueStatusLabel, issueStatuses, warrantyLeft, type Issue, type IssueStatus } from "@/lib/aftersale";
import { apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { formatDate } from "@/lib/labels";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Field } from "../ui/field";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { ContactActions, FilterTabs, RelativeTime } from "./admin-ui";
import { PhotoGallery } from "./photo-gallery";

type AdminIssue = Issue & {
  saleId: string;
  saleNumber: string;
  listingId: string;
  listingTitle: string;
  buyerName: string;
  buyerPhone: string;
  warrantyUntil: string | null;
  open: boolean;
  history: Array<{ status: IssueStatus; at: string }>;
};

const tone = (status: IssueStatus) =>
  status === "cozuldu" ? "ok" : status === "kapsam-disi" ? "outline" : status === "alindi" ? "warn" : "neutral";

export const IssueStatusBadge = ({ status }: { status: IssueStatus }) => <Badge tone={tone(status)}>{issueStatusLabel[status]}</Badge>;

const IssueCard = ({ issue, onSaved }: { issue: AdminIssue; onSaved: (issue: AdminIssue) => void }) => {
  const toast = useToast();
  const [status, setStatus] = useState<IssueStatus>(issue.status);
  const [reply, setReply] = useState(issue.reply);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const changed = status !== issue.status || reply !== issue.reply;
  const left = warrantyLeft(issue.warrantyUntil, new Date(issue.createdAt));

  const save = () => {
    setSaving(true);
    setError(undefined);
    apiPost<{ issue: AdminIssue }>("admin/issue", { id: issue.id, status, reply })
      .then(({ issue: saved }) => {
        onSaved({ ...issue, ...saved, open: issueOpen(saved.status) });
        toast("Talep güncellendi, alıcıya bildirildi");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setSaving(false));
  };

  return (
    <article className="rounded-xl border border-line bg-canvas">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="min-w-0">
          <p className="font-mono text-xs text-subtle">{issue.saleNumber}</p>
          <Link href={`/yonetim/ilan/?id=${encodeURIComponent(issue.listingId)}`} className="font-display font-bold hover:underline">
            {issue.listingTitle}
          </Link>
          <p className="mt-0.5 text-xs text-muted">
            <RelativeTime iso={issue.createdAt} /> ·{" "}
            {issue.warrantyUntil ? `garanti son günü ${formatDate(`${issue.warrantyUntil}T12:00:00`)}` : "garantisiz satış"}
            {left !== null && ` (talep açıldığında ${left} gün kalmıştı)`}
          </p>
        </div>
        <IssueStatusBadge status={issue.status} />
      </header>
      <div className="grid gap-6 p-5 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div>
            <p className="text-sm font-semibold">{issue.buyerName}</p>
            {issue.buyerPhone && <ContactActions phone={issue.buyerPhone} name={issue.buyerName} compact />}
          </div>
          <p className="whitespace-pre-line text-sm leading-relaxed">{issue.text}</p>
          {issue.photos.length > 0 && <PhotoGallery photos={issue.photos} title="Talep fotoğrafları" />}
          {issue.history.length > 1 && (
            <ol className="flex flex-col gap-1 text-xs text-muted">
              {issue.history.map((step, index) => (
                <li key={index}>
                  {formatDate(step.at)} · {issueStatusLabel[step.status]}
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <Field label="Durum">
            {(props) => (
              <select {...props} value={status} onChange={(event) => setStatus(event.target.value as IssueStatus)} className={inputClass(false)}>
                {issueStatuses.map((value) => (
                  <option key={value} value={value}>
                    {issueStatusLabel[value]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Alıcıya not" optional hint="E-postada ve alıcının Hesabım sayfasında görünür.">
            {(props) => (
              <textarea {...props} rows={3} maxLength={500} value={reply} onChange={(event) => setReply(event.target.value)} className={inputClass(false)} />
            )}
          </Field>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button onClick={save} disabled={!changed || saving}>
            {saving ? "Kaydediliyor…" : "Kaydet ve bildir"}
          </Button>
        </div>
      </div>
    </article>
  );
};

type Filter = "open" | "closed" | "";

/** Warranty claims buyers opened from Hesabım. Open ones first. */
export const AdminWarranty = () => {
  const [issues, setIssues] = useState<AdminIssue[]>();
  const [filter, setFilter] = useState<Filter>("open");
  const [error, setError] = useState<string>();

  const load = useCallback(() => {
    apiGet<{ issues: AdminIssue[] }>("admin/issues")
      .then(({ issues: found }) => setIssues(found))
      .catch((reason) => setError(errorText(reason)));
  }, []);

  useEffect(() => {
    if (serverMode) load();
  }, [load]);

  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="Garanti Talepleri" />
        <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
          Garanti talepleri kurozen.tr üzerindeki PHP ve MySQL kurulumu ile çalışır.
        </EmptyState>
      </>
    );
  }

  const open = issues?.filter((issue) => issue.open) ?? [];
  const shown = (issues ?? []).filter((issue) => (filter === "" ? true : filter === "open" ? issue.open : !issue.open));

  return (
    <>
      <AdminPageHeader
        title="Garanti Talepleri"
        description="Alıcıların Hesabım'dan bildirdiği sorunlar. Her durum değişikliğinde alıcıya e-posta gider."
      />
      {error && <Notice tone="danger">{error}</Notice>}
      {!issues ? (
        <LoadingBlock label="Talepler yükleniyor" />
      ) : (
        <div className="flex flex-col gap-4">
          <FilterTabs
            label="Talep durumu"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "open", label: "Açık", count: open.length },
              { value: "closed", label: "Kapanan", count: issues.length - open.length },
              { value: "", label: "Tümü", count: issues.length },
            ]}
          />
          {shown.length === 0 ? (
            <EmptyState icon={ShieldCheck} title={filter === "open" ? "Açık talep yok" : "Talep yok"}>
              Alıcılar garanti süresi içinde Hesabım sayfasından sorun bildirebilir.
            </EmptyState>
          ) : (
            shown.map((issue) => (
              <IssueCard
                key={`${issue.id}-${issue.updatedAt}`}
                issue={issue}
                onSaved={(saved) => setIssues((current) => current?.map((item) => (item.id === saved.id ? saved : item)))}
              />
            ))
          )}
        </div>
      )}
    </>
  );
};

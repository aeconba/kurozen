"use client";

import {
  Bold,
  Eye,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  PenLine,
  Quote,
  ServerOff,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { blogCategories, plainText, POST_LIMITS, postPath, readMinutes, slugify, type BlogCategory } from "@/lib/blog";
import { uploadPublicPhoto } from "@/lib/photos";
import type { Photo } from "@/lib/types";
import { PostBody } from "../blog/post-body";
import { PhotoView } from "../photo";
import { Badge } from "../ui/badge";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { Field } from "../ui/field";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { useToast } from "../ui/toast";
import type { AdminPost } from "./admin-blog";
import { AdminPageHeader } from "./admin-shell";

type Draft = {
  id?: string;
  base?: number;
  title: string;
  slug: string;
  excerpt: string;
  category: BlogCategory;
  cover: Photo | null;
  body: string;
  status: "taslak" | "yayinda";
};

const empty: Draft = { title: "", slug: "", excerpt: "", category: "rehber", cover: null, body: "", status: "taslak" };

type Tool = { icon: LucideIcon; label: string; apply: (selected: string) => { text: string; block?: boolean } };

const tools: Tool[] = [
  { icon: Heading2, label: "Bölüm başlığı", apply: (s) => ({ text: `## ${s || "Bölüm başlığı"}`, block: true }) },
  { icon: Heading3, label: "Ara başlık", apply: (s) => ({ text: `### ${s || "Ara başlık"}`, block: true }) },
  { icon: Bold, label: "Kalın", apply: (s) => ({ text: `**${s || "kalın yazı"}**` }) },
  { icon: Italic, label: "Eğik", apply: (s) => ({ text: `*${s || "eğik yazı"}*` }) },
  { icon: List, label: "Madde listesi", apply: (s) => ({ text: (s || "madde").split("\n").map((line) => `- ${line}`).join("\n"), block: true }) },
  { icon: ListOrdered, label: "Numaralı liste", apply: (s) => ({ text: (s || "madde").split("\n").map((line, i) => `${i + 1}. ${line}`).join("\n"), block: true }) },
  { icon: Quote, label: "Alıntı", apply: (s) => ({ text: `> ${s || "alıntı"}`, block: true }) },
  { icon: Link2, label: "Bağlantı", apply: (s) => ({ text: `[${s || "bağlantı metni"}](/ilanlar/)` }) },
  { icon: Minus, label: "Ayırıcı çizgi", apply: () => ({ text: "---", block: true }) },
];

/** Yönetim → Blog → yazı: write in Markdown with a toolbar, see the post as it will look, save or publish. */
export const AdminPostEditor = () => {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const id = params.get("id");
  const [draft, setDraft] = useState<Draft | null>(id ? null : empty);
  const [saved, setSaved] = useState<string>(JSON.stringify(empty));
  const [slugTouched, setSlugTouched] = useState(Boolean(id));
  const [view, setView] = useState<"yaz" | "onizle">("yaz");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const inlineFile = useRef<HTMLInputElement>(null);
  const coverFile = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!serverMode || !id) return;
    apiGet<{ posts: AdminPost[] }>("admin/posts")
      .then(({ posts }) => {
        const post = posts.find((item) => item.id === id);
        if (!post) {
          setError("Yazı bulunamadı. Silinmiş olabilir.");
          return;
        }
        const loaded: Draft = {
          id: post.id,
          base: post.version,
          title: post.title,
          slug: post.slug,
          excerpt: post.excerpt,
          category: post.category,
          cover: post.cover,
          body: post.body,
          status: post.status,
        };
        setDraft(loaded);
        setSaved(JSON.stringify(loaded));
      })
      .catch((reason) => setError(errorText(reason)));
  }, [id]);

  const dirty = draft !== null && JSON.stringify(draft) !== saved;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="Blog Yazısı" />
        <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
          Blog yazıları kurozen.tr üzerindeki PHP ve MySQL kurulumu ile çalışır.
        </EmptyState>
      </>
    );
  }
  if (!draft) return error ? <Notice tone="danger">{error}</Notice> : <LoadingBlock label="Yazı yükleniyor" rows={6} />;

  const update = (patch: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...patch } : current));

  const insert = (make: (selected: string) => { text: string; block?: boolean }) => {
    const area = bodyRef.current;
    const start = area?.selectionStart ?? draft.body.length;
    const end = area?.selectionEnd ?? draft.body.length;
    const selected = draft.body.slice(start, end);
    const { text, block } = make(selected);
    const before = draft.body.slice(0, start);
    const after = draft.body.slice(end);
    const lead = block && before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const trail = block && after && !after.startsWith("\n\n") ? (after.startsWith("\n") ? "\n" : "\n\n") : "";
    const next = before + lead + text + trail + after;
    update({ body: next });
    const caret = before.length + lead.length + text.length;
    requestAnimationFrame(() => {
      area?.focus();
      area?.setSelectionRange(caret, caret);
    });
  };

  const pickInline = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setError(undefined);
    try {
      const alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 80);
      const photo = await uploadPublicPhoto(file, alt);
      insert(() => ({ text: `![${photo.alt}](photo:${photo.id})`, block: true }));
      toast("Görsel eklendi. Açıklamasını köşeli parantez içinde düzenleyebilirsin.");
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setUploading(false);
    }
  };

  const pickCover = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setError(undefined);
    try {
      update({ cover: await uploadPublicPhoto(file, draft.title) });
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setUploading(false);
    }
  };

  const save = async (status: Draft["status"]) => {
    if (!draft.title.trim() || !draft.body.trim()) {
      setError("Başlık ve yazı boş olamaz.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const { post } = await apiPost<{ post: AdminPost }>("admin/post", { post: { ...draft, slug: draft.slug || slugify(draft.title), status } });
      const next: Draft = { ...draft, id: post.id, base: post.version, slug: post.slug, status: post.status };
      setDraft(next);
      setSaved(JSON.stringify(next));
      setSlugTouched(true);
      toast(status === "yayinda" ? (draft.status === "yayinda" ? "Yazı güncellendi" : "Yazı yayımlandı") : draft.status === "yayinda" ? "Yazı yayından kaldırıldı" : "Taslak kaydedildi");
      if (!id) router.replace(`/yonetim/blog/yazi/?id=${encodeURIComponent(post.id)}`);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!draft.id) return;
    setBusy(true);
    try {
      await apiPost("admin/post-delete", { id: draft.id });
      setSaved(JSON.stringify(draft));
      toast("Yazı silindi");
      router.push("/yonetim/blog/");
    } catch (reason) {
      setError(errorText(reason));
      setBusy(false);
    }
  };

  const words = plainText(draft.body).split(/\s+/).filter(Boolean).length;
  const published = draft.status === "yayinda";

  return (
    <>
      <AdminPageHeader
        title={draft.id ? "Yazıyı Düzenle" : "Yeni Yazı"}
        description="Başlıkları, listeleri ve görselleri araç çubuğuyla ekle; Önizleme sekmesinde yazının sitede nasıl görüneceğini gör."
        actions={
          <>
            {published && (
              <ButtonLink href={postPath(draft.slug)} variant="secondary" target="_blank" rel="noopener noreferrer">
                Sitede Gör
              </ButtonLink>
            )}
            <Button variant="secondary" disabled={busy || uploading} onClick={() => save("taslak")}>
              {published ? "Yayından Kaldır" : "Taslak Kaydet"}
            </Button>
            <Button disabled={busy || uploading} onClick={() => save("yayinda")}>
              {published ? "Güncelle" : "Yayımla"}
            </Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={published ? "ok" : "warn"}>{published ? "Yayında" : "Taslak"}</Badge>
        {dirty && <span className="text-muted">Kaydedilmemiş değişiklikler var</span>}
      </div>
      {error && <Notice tone="danger" className="mb-4" live>{error}</Notice>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">
          <Field label="Başlık" hint={`${draft.title.length}/${POST_LIMITS.title}`}>
            {(props) => (
              <input
                {...props}
                value={draft.title}
                maxLength={POST_LIMITS.title}
                onChange={(event) => update({ title: event.target.value, ...(slugTouched ? {} : { slug: slugify(event.target.value) }) })}
                className={inputClass(false, "font-display text-lg font-semibold")}
                placeholder="İkinci El Ekran Kartı Alırken Nelere Dikkat Edilmeli?"
              />
            )}
          </Field>

          <div className="rounded-xl border border-line">
            <div className="flex flex-wrap items-center gap-1 border-b border-line p-1.5">
              <div role="tablist" aria-label="Görünüm" className="mr-2 inline-flex rounded-lg bg-surface p-0.5">
                {(["yaz", "onizle"] as const).map((value) => (
                  <button
                    key={value}
                    role="tab"
                    type="button"
                    aria-selected={view === value}
                    onClick={() => setView(value)}
                    className={cn("inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium", view === value ? "bg-canvas text-fg shadow-sm" : "text-muted hover:text-fg")}
                  >
                    {value === "yaz" ? <PenLine className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                    {value === "yaz" ? "Yaz" : "Önizleme"}
                  </button>
                ))}
              </div>
              {view === "yaz" && (
                <>
                  {tools.map((tool) => (
                    <button
                      key={tool.label}
                      type="button"
                      title={tool.label}
                      aria-label={tool.label}
                      onClick={() => insert(tool.apply)}
                      className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-raised hover:text-fg"
                    >
                      <tool.icon className="size-4" aria-hidden />
                    </button>
                  ))}
                  <button
                    type="button"
                    title="Görsel ekle"
                    disabled={uploading}
                    onClick={() => inlineFile.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm text-muted hover:bg-raised hover:text-fg disabled:opacity-50"
                  >
                    <ImagePlus className="size-4" aria-hidden />
                    {uploading ? "Yükleniyor…" : "Görsel"}
                  </button>
                  <input ref={inlineFile} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={pickInline} aria-label="Yazıya görsel ekle" />
                </>
              )}
            </div>
            {view === "yaz" ? (
              <textarea
                ref={bodyRef}
                aria-label="Yazı"
                value={draft.body}
                maxLength={POST_LIMITS.body}
                onChange={(event) => update({ body: event.target.value })}
                rows={24}
                className="block min-h-[28rem] w-full resize-y rounded-b-xl bg-canvas p-4 font-mono text-[14px] leading-relaxed outline-none"
                placeholder={"Giriş paragrafı…\n\n## İlk başlık\n\nMetin…"}
              />
            ) : (
              <div className="min-h-[28rem] rounded-b-xl bg-canvas p-5 sm:p-8">
                {draft.body.trim() ? <PostBody source={draft.body} /> : <p className="text-sm text-muted">Önizlenecek yazı yok.</p>}
              </div>
            )}
          </div>
          <p className="text-xs text-subtle">
            {words} kelime · yaklaşık {readMinutes(draft.body)} dk okuma. Yazım: <code>## Başlık</code>, <code>**kalın**</code>,{" "}
            <code>*eğik*</code>, <code>- madde</code>, <code>[metin](/adres/)</code>. Boş satır yeni paragraf açar.
          </p>
        </div>

        <aside className="flex flex-col gap-5">
          <div className="flex flex-col gap-3 rounded-xl border border-line p-4">
            <p className="text-sm font-semibold">Kapak Görseli</p>
            {draft.cover ? (
              <>
                <PhotoView photo={draft.cover} alt="" sizes="aspect-[16/9]" className="rounded-lg border border-line" />
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={uploading} onClick={() => coverFile.current?.click()}>
                    Değiştir
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => update({ cover: null })}>
                    Kaldır
                  </Button>
                </div>
                <Field label="Görsel açıklaması" hint="Görme engelliler ve Google için kısa açıklama">
                  {(props) => (
                    <input
                      {...props}
                      value={draft.cover?.alt ?? ""}
                      maxLength={160}
                      onChange={(event) => update({ cover: draft.cover ? { ...draft.cover, alt: event.target.value } : null })}
                      className={inputClass()}
                    />
                  )}
                </Field>
              </>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => coverFile.current?.click()}
                className="flex aspect-[16/9] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong text-sm text-muted hover:border-fg hover:text-fg"
              >
                <ImagePlus className="size-6" strokeWidth={1.5} aria-hidden />
                {uploading ? "Yükleniyor…" : "Kapak görseli seç"}
              </button>
            )}
            <input ref={coverFile} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={pickCover} aria-label="Kapak görseli seç" />
          </div>

          <Field label="Kategori">
            {(props) => (
              <select {...props} value={draft.category} onChange={(event) => update({ category: event.target.value as BlogCategory })} className={inputClass()}>
                {Object.entries(blogCategories).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            )}
          </Field>

          <Field label="Özet" hint={`Listede ve Google sonucunda görünür. ${draft.excerpt.length}/${POST_LIMITS.excerpt}`} optional>
            {(props) => (
              <textarea {...props} value={draft.excerpt} maxLength={POST_LIMITS.excerpt} rows={4} onChange={(event) => update({ excerpt: event.target.value })} className={inputClass()} />
            )}
          </Field>

          <Field label="Adres" hint={`kurozen.tr${postPath(draft.slug || slugify(draft.title) || "yazi-adresi")}`}>
            {(props) => (
              <input
                {...props}
                value={draft.slug}
                maxLength={POST_LIMITS.slug}
                onChange={(event) => {
                  setSlugTouched(true);
                  update({ slug: slugify(event.target.value) || event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") });
                }}
                className={inputClass(false, "font-mono text-sm")}
              />
            )}
          </Field>
          {published && <p className="-mt-3 text-xs text-subtle">Yayındaki yazının adresini değiştirirsen eski bağlantı çalışmaz.</p>}

          {draft.id && (
            <Button variant="ghost" className="justify-start text-danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" aria-hidden />
              Yazıyı Sil
            </Button>
          )}
        </aside>
      </div>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Yazı silinsin mi?"
        description={`"${draft.title}" yazısı, beğenileri, yorumları ve görselleri kalıcı olarak silinir.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Vazgeç</Button>
            <Button variant="danger" disabled={busy} onClick={remove}>Yazıyı Sil</Button>
          </>
        }
      >
        {published && <p className="text-sm text-muted">Yazı şu an yayında; silindiğinde adresi de çalışmaz.</p>}
      </Dialog>
    </>
  );
};

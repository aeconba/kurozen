"use client";

import { Copy, ExternalLink, EyeOff, ImageOff, KeyRound, Rss, ServerOff, Trash2, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, apiPost, errorText, serverMode } from "@/lib/api";
import { formatDate } from "@/lib/labels";
import { newsPath, newsTagLabel, type AdminNewsData, type AdminNewsItem, type NewsStatus } from "@/lib/news";
import { NewsCover } from "../news/news-cover";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { EmptyState, LoadingBlock, Notice } from "../ui/states";
import { useToast } from "../ui/toast";
import { AdminPageHeader } from "./admin-shell";
import { FilterTabs, RelativeTime } from "./admin-ui";

type Filter = "tumu" | NewsStatus;

/** The writer's key: whether one is set, a new one (shown once, right after it is made), and the last batch. */
const KeyCard = ({ data, onKey }: { data: AdminNewsData; onKey: () => void }) => {
  const toast = useToast();
  const [fresh, setFresh] = useState<string>();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const make = () => {
    setBusy(true);
    setError(undefined);
    apiPost<{ key: string }>("admin/news-key", {})
      .then(({ key }) => {
        setFresh(key);
        setAsking(false);
        onKey();
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setBusy(false));
  };

  return (
    <section aria-labelledby="haber-anahtari" className="mb-6 rounded-xl border border-line bg-canvas p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="haber-anahtari" className="flex items-center gap-2 font-display text-base font-bold">
            <KeyRound className="size-4" aria-hidden />
            Gönderim Anahtarı
          </h2>
          <p className="mt-1 text-sm text-muted">
            {data.key.set ? (
              <>Anahtar kurulu{data.key.createdAt && <> · oluşturma: {formatDate(data.key.createdAt)}</>}</>
            ) : (
              "Anahtar henüz oluşturulmadı. Haberlerin gelmesi için bir anahtar oluştur ve Claude'un açtığı güvenli forma kaydet."
            )}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            <Upload className="size-3.5" aria-hidden />
            {data.lastIngest ? (
              <>
                Son gönderim <RelativeTime iso={data.lastIngest.at} /> · {data.lastIngest.created} haber eklendi
                {data.lastIngest.skipped > 0 && <>, {data.lastIngest.skipped} atlandı</>}
              </>
            ) : (
              "Henüz haber gelmedi."
            )}
          </p>
        </div>
        {!fresh && (
          <Button variant={data.key.set ? "secondary" : "primary"} disabled={busy} onClick={() => (data.key.set ? setAsking(true) : make())}>
            {data.key.set ? "Yeni Anahtar Oluştur" : "Anahtar Oluştur"}
          </Button>
        )}
      </div>
      {error && <Notice tone="danger" className="mt-4">{error}</Notice>}
      {fresh && (
        <div className="mt-4 rounded-lg border border-line-strong bg-raised p-4">
          <label htmlFor="haber-anahtari-degeri" className="text-sm font-semibold">Haber anahtarı</label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id="haber-anahtari-degeri"
              readOnly
              value={fresh}
              onFocus={(event) => event.currentTarget.select()}
              className="h-10 min-w-0 flex-1 rounded-md border border-line bg-canvas px-3 font-mono text-xs"
            />
            <Button
              variant="secondary"
              onClick={() => void navigator.clipboard?.writeText(fresh).then(() => toast("Anahtar kopyalandı"))}
            >
              <Copy className="size-4" aria-hidden />
              Kopyala
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted">
            Bu anahtar yalnızca şimdi gösterilir. Kimseyle paylaşma ve sohbete yapıştırma; yalnızca Claude&apos;un açtığı güvenli forma yaz.
          </p>
        </div>
      )}
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Yeni anahtar oluşturulsun mu?"
        description="Eski anahtar hemen çalışmaz olur. Haberlerin gelmeye devam etmesi için yeni anahtarı güvenli forma kaydetmen gerekir."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAsking(false)}>Vazgeç</Button>
            <Button disabled={busy} onClick={make}>Yeni Anahtar Oluştur</Button>
          </div>
        }
      >
        {null}
      </Dialog>
    </section>
  );
};

/** Yönetim → KurozenNews: the writer's key, the news it sent, hide / publish again / delete. */
export const AdminNews = () => {
  const toast = useToast();
  const [data, setData] = useState<AdminNewsData>();
  const [filter, setFilter] = useState<Filter>("tumu");
  const [busy, setBusy] = useState<string>();
  const [deleting, setDeleting] = useState<AdminNewsItem>();
  const [unimaging, setUnimaging] = useState<AdminNewsItem>();
  const [error, setError] = useState<string>();

  const load = () =>
    apiGet<AdminNewsData>("admin/news")
      .then(setData)
      .catch((reason) => setError(errorText(reason)));

  useEffect(() => {
    if (serverMode) void load();
  }, []);

  if (!serverMode) {
    return (
      <>
        <AdminPageHeader title="KurozenNews" />
        <EmptyState icon={ServerOff} title="Bu sayfa sunucu gerektirir">
          KurozenNews haberleri kurozen.tr üzerindeki PHP ve MySQL kurulumu ile çalışır.
        </EmptyState>
      </>
    );
  }

  const setStatus = (item: AdminNewsItem, status: NewsStatus) => {
    setBusy(item.id);
    apiPost("admin/news-status", { id: item.id, status })
      .then(() => {
        setData((current) => current && { ...current, news: current.news.map((n) => (n.id === item.id ? { ...n, status } : n)) });
        toast(status === "gizli" ? "Haber gizlendi" : "Haber yayına alındı");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setBusy(undefined));
  };

  const removeImage = (item: AdminNewsItem) => {
    setBusy(item.id);
    apiPost("admin/news-image-remove", { id: item.id })
      .then(() => {
        setData((current) => current && { ...current, news: current.news.map((n) => (n.id === item.id ? { ...n, image: null } : n)) });
        setUnimaging(undefined);
        toast("Görsel kaldırıldı");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setBusy(undefined));
  };

  const remove = (item: AdminNewsItem) => {
    setBusy(item.id);
    apiPost("admin/news-delete", { id: item.id })
      .then(() => {
        setData((current) => current && { ...current, news: current.news.filter((n) => n.id !== item.id) });
        setDeleting(undefined);
        toast("Haber silindi");
      })
      .catch((reason) => setError(errorText(reason)))
      .finally(() => setBusy(undefined));
  };

  const news = data?.news ?? [];
  const shown = filter === "tumu" ? news : news.filter((item) => item.status === filter);

  return (
    <>
      <AdminPageHeader
        title="KurozenNews"
        description="Donanım haberlerini her gün zamanlanmış görev yazar ve bu anahtarla siteye gönderir. Yayımlanan haberler News&Blog sayfasında görünür; istemediğini gizle ya da sil, uygun bulmadığın üretici görselini kaldır."
      />
      {error && <Notice tone="danger" className="mb-4">{error}</Notice>}
      {!data ? (
        <LoadingBlock label="Haberler yükleniyor" />
      ) : (
        <>
          <KeyCard data={data} onKey={() => void load()} />
          <div className="mb-5">
            <FilterTabs
              label="Haber durumu"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "tumu", label: "Tümü", count: news.length },
                { value: "yayinda", label: "Yayında", count: news.filter((item) => item.status === "yayinda").length },
                { value: "gizli", label: "Gizli", count: news.filter((item) => item.status === "gizli").length },
              ]}
            />
          </div>
          {shown.length === 0 ? (
            <EmptyState icon={Rss} title={news.length === 0 ? "Henüz haber yok" : "Bu listede haber yok"}>
              {news.length === 0 ? "Anahtar kurulup zamanlanmış görev çalışınca haberler burada görünür." : "Başka bir sekmeye bak."}
            </EmptyState>
          ) : (
            <ul className="flex flex-col gap-3">
              {shown.map((item) => (
                <li key={item.id} className="flex gap-4 rounded-xl border border-line bg-canvas p-3 sm:p-4">
                  <NewsCover news={item} size="thumb" className="w-24 shrink-0 self-start rounded-lg sm:w-36" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={item.status === "yayinda" ? "ok" : "outline"}>{item.status === "yayinda" ? "Yayında" : "Gizli"}</Badge>
                      <span className="text-xs text-muted">
                        {item.tags.map(newsTagLabel).join(", ")} · {formatDate(item.publishedAt)}
                      </span>
                    </div>
                    <a
                      href={newsPath(item.slug)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 font-semibold leading-snug hover:underline"
                    >
                      {item.title}
                    </a>
                    <p className="mt-1 line-clamp-2 text-sm text-muted">{item.summary}</p>
                    <p className="mt-1.5 flex flex-wrap gap-x-3 text-xs text-muted tabular-nums">
                      <span>{item.likes} beğeni · {item.dislikes} beğenmeme · {item.comments} yorum</span>
                      {item.image && (
                        <span>
                          Görsel: {item.image.credit}
                          {item.image.source && " "}
                          {item.image.source && (
                            <a href={item.image.source} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-fg">
                              kaynak
                            </a>
                          )}
                        </span>
                      )}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                      {item.status === "yayinda" ? (
                        <Button size="sm" variant="secondary" disabled={busy === item.id} onClick={() => setStatus(item, "gizli")} aria-label={`Gizle: ${item.title}`}>
                          <EyeOff className="size-3.5" aria-hidden />
                          Gizle
                        </Button>
                      ) : (
                        <Button size="sm" variant="secondary" disabled={busy === item.id} onClick={() => setStatus(item, "yayinda")} aria-label={`Yayına al: ${item.title}`}>
                          Yayına Al
                        </Button>
                      )}
                      {item.image && (
                        <Button size="sm" variant="ghost" disabled={busy === item.id} onClick={() => setUnimaging(item)} aria-label={`Görseli kaldır: ${item.title}`}>
                          <ImageOff className="size-3.5" aria-hidden />
                          Görseli Kaldır
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" disabled={busy === item.id} onClick={() => setDeleting(item)} aria-label={`Sil: ${item.title}`}>
                        <Trash2 className="size-3.5" aria-hidden />
                        Sil
                      </Button>
                      {item.sources[0] && (
                        <a
                          href={item.sources[0].url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-fg"
                        >
                          Kaynak: {item.sources[0].name}
                          <ExternalLink className="size-3" aria-hidden />
                        </a>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <Dialog
        open={unimaging !== undefined}
        onClose={() => setUnimaging(undefined)}
        title={unimaging ? `“${unimaging.title}” haberinin görseli kaldırılsın mı?` : ""}
        description="Görsel sunucudan silinir; haber Kurozen'in çizilmiş kapağıyla görünmeye devam eder."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setUnimaging(undefined)}>Vazgeç</Button>
            <Button variant="danger" disabled={busy !== undefined} onClick={() => unimaging && removeImage(unimaging)}>
              <ImageOff className="size-4" aria-hidden />
              Görseli Kaldır
            </Button>
          </div>
        }
      >
        {null}
      </Dialog>
      <Dialog
        open={deleting !== undefined}
        onClose={() => setDeleting(undefined)}
        title={deleting ? `“${deleting.title}” silinsin mi?` : ""}
        description="Silinen haber geri gelmez. Sadece sitede görünmesin istiyorsan gizlemen yeterli."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(undefined)}>Vazgeç</Button>
            <Button variant="danger" disabled={busy !== undefined} onClick={() => deleting && remove(deleting)}>
              <Trash2 className="size-4" aria-hidden />
              Haberi Sil
            </Button>
          </div>
        }
      >
        {null}
      </Dialog>
    </>
  );
};

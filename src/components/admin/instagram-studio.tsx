"use client";

import { Check, Copy, Download, Loader2, Share2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { carouselSlides, caption, defaultTemplate, FORMATS, SLIDE_LABELS, TEMPLATE_RULES, TEMPLATES, templateOff, type SlideKind, type StudioFormat, type StudioTemplate } from "@/lib/instagram";
import { renderStudio, studioFileName, type StudioSlide } from "@/lib/instagram-render";
import { photoUrls } from "@/lib/photos";
import type { Listing } from "@/lib/types";
import { Button, buttonClass } from "../ui/button";
import { cn } from "../ui/cn";
import { Dialog } from "../ui/dialog";
import { Checkbox } from "../ui/field";
import { Notice } from "../ui/states";
import { inputClass } from "../ui/styles";
import { listingUrl } from "../listings/share-dialog";

/** One drawn image; `format` is the size it was drawn at, which can lag the picker while a new one renders. */
type Made = { key: string; label: string; format: StudioFormat; blob: Blob; url: string; name: string };
type Mode = "tek" | "seri";

const Segmented = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; hint?: string; off?: string | null }[];
  value: T;
  onChange: (value: T) => void;
}) => (
  <div>
    <p className="mb-1.5 text-sm font-semibold">{label}</p>
    <div role="group" aria-label={label} className="flex gap-1 rounded-lg bg-raised p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          disabled={Boolean(option.off)}
          title={option.off ?? undefined}
          onClick={() => onChange(option.value)}
          className={cn(
            "flex h-10 flex-1 flex-col items-center justify-center rounded-md px-2 font-display text-sm font-semibold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-40",
            value === option.value ? "bg-canvas text-fg shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          {option.label}
          {option.hint && <span className="text-[10px] font-medium text-subtle">{option.hint}</span>}
        </button>
      ))}
    </div>
  </div>
);

const canShareFiles = (files: File[]) =>
  typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files });

/**
 * Instagram Stüdyosu (panel): a story, portrait post or square image in four templates, or a carousel post
 * (cover, specs, report, photos, contact), with a ready caption and hashtags. Only the listing's own data is used.
 */
export const InstagramStudio = ({ listing, open, onClose, unsaved }: { listing: Listing; open: boolean; onClose: () => void; unsaved?: boolean }) => {
  // The time of this opening: a price drop saved a moment ago must count.
  const [now, setNow] = useState(() => new Date());
  const [mode, setMode] = useState<Mode>("tek");
  const [format, setFormat] = useState<StudioFormat>("gonderi");
  const [template, setTemplate] = useState<StudioTemplate>(() => defaultTemplate(listing, now));
  const [cover, setCover] = useState(0);
  const [collage, setCollage] = useState(false);
  const [skipped, setSkipped] = useState<SlideKind[]>([]);
  const [srcs, setSrcs] = useState<(string | null)[] | null>(null);
  const [made, setMade] = useState<Made[]>([]);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const madeRef = useRef<Made[]>([]);

  useEffect(() => {
    if (!open) return;
    const fresh = new Date();
    setNow(fresh);
    setTemplate(defaultTemplate(listing, fresh));
    setText(caption(listing, listingUrl(listing), fresh));
  }, [open, listing]);

  // Photo addresses while the studio is open.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    let release = () => {};
    photoUrls(listing.photos).then((result) => {
      release = result.release;
      if (alive) setSrcs(result.srcs);
      else result.release();
    });
    return () => {
      alive = false;
      release();
      setSrcs(null);
    };
  }, [open, listing.photos]);

  const photos = useMemo(() => (srcs ?? []).map((src, index) => ({ src, index })).filter((item): item is { src: string; index: number } => item.src !== null), [srcs]);
  const ordered = useMemo(() => {
    const first = photos.find((item) => item.index === cover) ?? photos[0];
    return first ? [first.src, ...photos.filter((item) => item !== first).map((item) => item.src)] : [];
  }, [photos, cover]);
  const slides = carouselSlides(listing);
  const chosenSlides = slides.filter((slide) => !skipped.includes(slide));
  const seriesFormat: StudioFormat = format === "hikaye" ? "gonderi" : format;
  const canCollage = format === "hikaye" && template !== "teknik" && photos.length >= 3;
  const coverTemplate: StudioSlide = defaultTemplate(listing, now);

  // Draw again whenever a choice changes; an older drawing that finishes late is dropped.
  const plan = JSON.stringify({ mode, format: mode === "seri" ? seriesFormat : format, template, collage: canCollage && collage, chosenSlides, ordered });
  useEffect(() => {
    if (!open || srcs === null) return;
    let alive = true;
    setWorking(true);
    setError(undefined);
    const jobs: { key: string; label: string; slide: StudioSlide; format: StudioFormat; suffix: string }[] =
      mode === "tek"
        ? [{ key: "tek", label: TEMPLATES[template].label, slide: template, format, suffix: `${format}-${template}` }]
        : chosenSlides.map((slide, index) => ({
            key: slide,
            label: SLIDE_LABELS[slide],
            slide: slide === "kapak" ? coverTemplate : slide,
            format: seriesFormat,
            suffix: `${index + 1}-${slide}`,
          }));
    Promise.all(
      jobs.map(async (job) => {
        const blob = await renderStudio({ listing, format: job.format, slide: job.slide, photos: ordered, collage: canCollage && collage, series: mode === "seri", now });
        return { key: job.key, label: job.label, format: job.format, blob, url: URL.createObjectURL(blob), name: studioFileName(listing, job.suffix) };
      }),
    )
      .then((result) => {
        if (!alive) {
          result.forEach((item) => URL.revokeObjectURL(item.url));
          return;
        }
        madeRef.current.forEach((item) => URL.revokeObjectURL(item.url));
        madeRef.current = result;
        setMade(result);
      })
      .catch((problem) => alive && setError(problem instanceof Error ? problem.message : "Görsel oluşturulamadı."))
      .finally(() => alive && setWorking(false));
    return () => {
      alive = false;
    };
    // `plan` stands for every choice that changes the drawing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, srcs, plan, listing, now]);

  useEffect(
    () => () => {
      madeRef.current.forEach((item) => URL.revokeObjectURL(item.url));
      madeRef.current = [];
    },
    [],
  );

  const files = made.map((item) => new File([item.blob], item.name, { type: "image/png" }));
  const shareable = files.length > 0 && canShareFiles(files);

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Metni kopyala:", text);
    }
  };
  const share = async () => {
    try {
      await navigator.share({ files, title: listing.title });
    } catch {
      // Closing the share sheet is not an error.
    }
  };
  const downloadAll = async () => {
    for (const item of made) {
      const link = document.createElement("a");
      link.href = item.url;
      link.download = item.name;
      document.body.append(link);
      link.click();
      link.remove();
      await new Promise((resolve) => window.setTimeout(resolve, 300));
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Instagram Stüdyosu" description={listing.title} size="lg">
      <div className="flex flex-col gap-6">
        {unsaved && <Notice tone="warn">Kaydedilmemiş değişiklikler görsellerde yok. Önce kaydet.</Notice>}
        {listing.photos.length === 0 && <Notice>Bu ilanda fotoğraf yok; görseller yazı ağırlıklı hazırlanır. Fotoğraf ekleyip kaydedersen kapakta kullanılır.</Notice>}
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <section aria-label="Önizleme" className="flex flex-col gap-3">
            {mode === "tek" ? (
              <div className={cn("relative mx-auto w-full overflow-hidden rounded-xl border border-line bg-raised", format === "hikaye" ? "max-w-[240px]" : "max-w-[320px]")}>
                {made[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- generated blob preview
                  <img src={made[0].url} alt={`${listing.title}: ${FORMATS[made[0].format].label.toLocaleLowerCase("tr")} görseli`} width={FORMATS[made[0].format].width} height={FORMATS[made[0].format].height} className="block h-auto w-full" />
                ) : (
                  <div style={{ aspectRatio: `${FORMATS[format].width} / ${FORMATS[format].height}` }} />
                )}
                {working && (
                  <span className="absolute inset-0 flex items-center justify-center bg-canvas/40" role="status">
                    <Loader2 className="size-6 animate-spin" aria-hidden />
                    <span className="sr-only">Görsel hazırlanıyor</span>
                  </span>
                )}
              </div>
            ) : (
              <ol aria-label="Slaytlar" className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
                {made.map((item, index) => (
                  <li key={item.key} className="w-40 shrink-0 snap-start">
                    {/* eslint-disable-next-line @next/next/no-img-element -- generated blob preview */}
                    <img src={item.url} alt={`${index + 1}. slayt: ${item.label}`} width={FORMATS[item.format].width} height={FORMATS[item.format].height} className="block h-auto w-full rounded-lg border border-line" />
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-muted">
                        {index + 1}. {item.label}
                      </span>
                      <a href={item.url} download={item.name} className="font-semibold underline-offset-2 hover:underline">
                        İndir<span className="sr-only"> ({item.label})</span>
                      </a>
                    </div>
                  </li>
                ))}
                {working && made.length === 0 && (
                  <li className="flex h-48 w-40 items-center justify-center rounded-lg border border-line" role="status">
                    <Loader2 className="size-5 animate-spin" aria-hidden />
                    <span className="sr-only">Slaytlar hazırlanıyor</span>
                  </li>
                )}
              </ol>
            )}
            {error && (
              <Notice tone="danger" live>
                {error}
              </Notice>
            )}
            <div className="flex flex-wrap justify-center gap-2">
              {mode === "tek" && made[0] ? (
                <a href={made[0].url} download={made[0].name} className={buttonClass("primary", "md")}>
                  <Download className="size-4" aria-hidden />
                  Görseli İndir
                </a>
              ) : (
                <Button onClick={downloadAll} disabled={made.length === 0 || working}>
                  <Download className="size-4" aria-hidden />
                  {mode === "seri" ? `${made.length} Görseli İndir` : "Görseli İndir"}
                </Button>
              )}
              {shareable && (
                <Button variant="secondary" onClick={share} disabled={working}>
                  <Share2 className="size-4" aria-hidden />
                  Paylaş
                </Button>
              )}
            </div>
          </section>

          <section aria-label="Seçenekler" className="flex flex-col gap-4">
            <Segmented
              label="Ne hazırlayalım?"
              value={mode}
              onChange={setMode}
              options={[
                { value: "tek", label: "Tek Görsel" },
                { value: "seri", label: "Kaydırmalı Gönderi" },
              ]}
            />
            <Segmented
              label="Boyut"
              value={mode === "seri" ? seriesFormat : format}
              onChange={setFormat}
              options={(Object.keys(FORMATS) as StudioFormat[]).map((key) => ({
                value: key,
                label: FORMATS[key].label,
                hint: FORMATS[key].ratio,
                off: mode === "seri" && key === "hikaye" ? "Kaydırmalı gönderi hikâyede olmaz." : null,
              }))}
            />
            {mode === "tek" ? (
              <div>
                <Segmented
                  label="Şablon"
                  value={template}
                  onChange={setTemplate}
                  options={(Object.keys(TEMPLATES) as StudioTemplate[]).map((key) => ({ value: key, label: TEMPLATES[key].label, off: templateOff(listing, key, now) }))}
                />
                <p className="mt-1.5 text-xs text-subtle">
                  {TEMPLATES[template].text}
                  {(Object.keys(TEMPLATE_RULES) as StudioTemplate[])
                    .filter((key) => templateOff(listing, key, now))
                    .map((key) => ` ${TEMPLATE_RULES[key]}`)
                    .join("")}
                </p>
              </div>
            ) : (
              <fieldset>
                <legend className="mb-1.5 text-sm font-semibold">Slaytlar</legend>
                <div className="flex flex-col gap-2">
                  {slides.map((slide) => (
                    <Checkbox
                      key={slide}
                      checked={slide === "kapak" || !skipped.includes(slide)}
                      onChange={(on) => setSkipped((current) => (on ? current.filter((item) => item !== slide) : [...current, slide]))}
                    >
                      {SLIDE_LABELS[slide]}
                      {slide === "kapak" && " (her zaman)"}
                    </Checkbox>
                  ))}
                </div>
              </fieldset>
            )}
            {photos.length > 1 && (
              <div>
                <p className="mb-1.5 text-sm font-semibold">Kapak fotoğrafı</p>
                <div role="group" aria-label="Kapak fotoğrafı" className="flex flex-wrap gap-2">
                  {photos.map((item, position) => (
                    <button
                      key={item.index}
                      type="button"
                      aria-pressed={(photos.find((photo) => photo.index === cover) ?? photos[0]) === item}
                      aria-label={`${position + 1}. fotoğraf`}
                      onClick={() => setCover(item.index)}
                      className="relative size-14 overflow-hidden rounded-md border border-line aria-pressed:ring-2 aria-pressed:ring-fg aria-pressed:ring-offset-2 aria-pressed:ring-offset-canvas"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- local photo thumbnail */}
                      <img src={item.src} alt="" className="size-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {mode === "tek" && canCollage && (
              <Checkbox checked={collage} onChange={setCollage}>
                Kolaj: kapağın altına iki fotoğraf daha
              </Checkbox>
            )}
            {format === "hikaye" && mode === "tek" && (
              <p className="text-xs text-subtle">Hikâyede üst ve alt kenar Instagram&rsquo;ın düğmeleri için boş bırakılır.</p>
            )}
          </section>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <label htmlFor="ig-metin-alan" className="text-sm font-semibold">
              Açıklama ve etiketler
            </label>
            <Button variant="secondary" size="sm" onClick={copyText}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              <span aria-live="polite">{copied ? "Kopyalandı" : "Metni Kopyala"}</span>
            </Button>
          </div>
          <textarea id="ig-metin-alan" value={text} onChange={(event) => setText(event.target.value)} rows={8} className={inputClass(false, "font-mono text-xs leading-relaxed")} />
          <p className="mt-1.5 text-xs text-subtle">Instagram paylaşırken metni almaz: önce kopyala, sonra gönderiye yapıştır.</p>
        </div>
      </div>
    </Dialog>
  );
};

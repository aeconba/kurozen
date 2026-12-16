import { Check, Minus, X } from "lucide-react";
import { currentStepNumber, offerProgress, type ProgressStep } from "@/lib/offer-progress";
import type { Offer } from "@/lib/types";
import { cn } from "../ui/cn";

const srState: Record<ProgressStep["state"], string> = {
  done: "Tamamlandı",
  current: "Şu anki adım",
  upcoming: "Sırada",
  skipped: "Gerekmedi",
};

/** A step counts as passed once the offer is on it or beyond it, so the line leading to it is filled. */
const passed = (step: ProgressStep) => step.state !== "upcoming";

const circleClass = (step: ProgressStep) => {
  if (step.state === "done") {
    if (step.tone === "ok") return "bg-ok text-canvas";
    if (step.tone === "danger") return "bg-danger text-canvas";
    return "bg-fg text-canvas";
  }
  if (step.state === "current") {
    return step.tone === "warn"
      ? "border-2 border-warn bg-warn-soft text-warn ring-4 ring-warn/15"
      : "border-2 border-fg bg-canvas text-fg ring-4 ring-fg/10";
  }
  if (step.state === "skipped") return "border border-dashed border-line-strong text-subtle";
  return "border border-line-strong text-subtle";
};

const StepMark = ({ step, number }: { step: ProgressStep; number: number }) => {
  if (step.state === "skipped") return <Minus className="size-4" aria-hidden />;
  if (step.state !== "done") return <span className="tabular-nums">{number}</span>;
  if (step.key === "sonuc" && step.tone !== "ok") return <X className="size-4" strokeWidth={2.5} aria-hidden />;
  return <Check className="size-4" strokeWidth={2.5} aria-hidden />;
};

const noteClass = (step: ProgressStep) => (step.tone === "warn" ? "text-warn" : "text-muted");

const labelClass = (step: ProgressStep) => {
  if (step.state === "upcoming" || step.state === "skipped") return "text-subtle";
  if (step.state === "done" && step.tone === "ok") return "text-ok";
  if (step.state === "done" && step.tone === "danger") return "text-danger";
  return "text-fg";
};

/** What happens next, in the seller's words; closed offers explain themselves in the panel below. */
const nextStepText = (offer: Offer, mailUpdates: boolean) => {
  if (offer.status === "inceleniyor") {
    return `Bileşenleri ve fotoğrafları inceliyoruz. Fiyat teklifimiz hazır olunca bu sayfada görünür.${
      mailUpdates ? " Durum değişince e-postayla da haber veririz." : ""
    }`;
  }
  if (offer.status === "bilgi-bekleniyor") {
    return "Sıra sende: istediğimiz bilgiyi ya da fotoğrafı aşağıdaki formdan gönder. Yanıtın gelince teklifin yeniden incelemeye girer.";
  }
  if (offer.status === "teklif-verildi") {
    return "Aşağıdaki fiyat teklifimizi kabul et ya da reddet. Kararın teklifi sonuçlandırır.";
  }
  return undefined;
};

/**
 * Sent → review → our price → result, with the current step marked and what comes next spelled out.
 * `mailUpdates` is true only when the seller is signed in to an account, so the server e-mails status changes.
 */
export const OfferProgress = ({ offer, mailUpdates = false }: { offer: Offer; mailUpdates?: boolean }) => {
  const steps = offerProgress(offer);
  const next = nextStepText(offer, mailUpdates);
  return (
    <section aria-labelledby="teklif-adimlari" className="rounded-xl border border-line px-3 py-5 sm:px-6 sm:py-6">
      <h2 id="teklif-adimlari" className="sr-only">
        Teklifin Hangi Adımda
      </h2>
      <ol className="grid grid-cols-4">
        {steps.map((step, index) => (
          <li
            key={step.key}
            aria-current={step.state === "current" ? "step" : undefined}
            className="relative flex min-w-0 flex-col items-center px-1 text-center"
          >
            {index > 0 && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-4 right-[calc(50%+22px)] left-[calc(-50%+22px)] h-0.5 -translate-y-1/2 rounded-full",
                  passed(step) ? "bg-fg" : "bg-line-strong",
                )}
              />
            )}
            <span
              aria-hidden
              className={cn("relative flex size-8 items-center justify-center rounded-full text-sm font-bold", circleClass(step))}
            >
              <StepMark step={step} number={index + 1} />
            </span>
            <span className={cn("mt-2.5 text-xs font-semibold leading-tight sm:text-sm", labelClass(step))}>
              <span className="sr-only">{srState[step.state]}: </span>
              {step.label}
            </span>
            {step.note && <span className={cn("mt-1 text-[11px] leading-tight font-medium sm:text-xs", noteClass(step))}>{step.note}</span>}
          </li>
        ))}
      </ol>
      {next && (
        <p className="mx-1 mt-5 border-t border-line pt-4 text-sm leading-relaxed text-muted sm:mx-0">
          <span className="font-semibold text-fg">Sırada ne var? </span>
          {next}
        </p>
      )}
    </section>
  );
};

/** Four thin segments for offer cards: how far the offer has come, at a glance. */
export const OfferProgressBar = ({ offer, className }: { offer: Offer; className?: string }) => {
  const steps = offerProgress(offer);
  const current = currentStepNumber(steps);
  const label = steps[current - 1]?.label ?? "";
  return (
    <div role="img" aria-label={`İlerleme: ${steps.length} adımın ${current}. adımı, ${label}`} className={cn("flex gap-1", className)}>
      {steps.map((step) => (
        <span
          key={step.key}
          className={cn(
            "h-1 flex-1 rounded-full",
            step.state === "upcoming" && "bg-line",
            step.state === "skipped" && "bg-line-strong",
            step.state === "current" && (step.tone === "warn" ? "bg-warn" : "bg-fg"),
            step.state === "done" && (step.tone === "ok" ? "bg-ok" : step.tone === "danger" ? "bg-danger" : "bg-fg"),
          )}
        />
      ))}
    </div>
  );
};

import { Camera } from "lucide-react";

const ITEMS = ["Kasa önden ve yan kapağı açık", "Ekran kartının arka yüzü ve etiketi", "Güç kaynağının etiketi", "Sistem bilgisi ekranı", "Seri numarası"];

/** What to photograph: text only, no sample pictures. */
export const PhotoGuide = () => (
  <section aria-labelledby="fotograf-rehberi" className="rounded-xl border border-line p-4">
    <h3 id="fotograf-rehberi" className="flex items-center gap-2 text-sm font-semibold">
      <Camera className="size-4 text-muted" aria-hidden />
      Fotoğraf rehberi
    </h3>
    <p className="mt-1.5 text-sm text-muted">Şunların net fotoğrafları teklifini hızlandırır:</p>
    <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
      {ITEMS.map((item) => (
        <li key={item} className="flex items-start gap-2">
          <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-subtle" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  </section>
);

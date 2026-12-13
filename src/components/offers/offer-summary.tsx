import type { OfferFields, OfferTrade, Photo } from "@/lib/types";
import { formatPrice } from "@/lib/labels";
import { parsePrice } from "@/lib/validation";
import { PhotoGallery } from "../admin/photo-gallery";
import { PhotoView } from "../photo";

const rows: Array<[keyof OfferFields, string]> = [
  ["cpu", "İşlemci"],
  ["gpu", "Ekran kartı"],
  ["ram", "RAM"],
  ["storage", "Depolama"],
  ["motherboard", "Anakart"],
  ["psu", "Güç kaynağı"],
  ["caseAndOther", "Kasa ve diğer bileşenler"],
  ["usage", "Kullanım durumu"],
  ["knownIssues", "Bilinen arızalar"],
  ["accessories", "Aksesuarlar"],
  ["description", "Açıklama"],
];

export const expectedPriceText = (fields: OfferFields) => {
  const value = parsePrice(fields.expectedPrice);
  return value ? formatPrice(value) : fields.expectedPrice;
};

/** Read-only view of an offer's details, used before sending and on the offer page. */
/** `zoomable` lets the seller open each photo larger (offer page); the form preview keeps plain thumbnails. */
export const OfferSummary = ({
  fields,
  photos,
  zoomable = false,
  hideHeader = false,
  trade,
}: {
  fields: OfferFields;
  photos: Photo[];
  /** Shown before sending: the listing picked for the exchange. */
  trade?: OfferTrade;
  zoomable?: boolean;
  /** Skip the title / price line when the page already shows them. */
  hideHeader?: boolean;
}) => (
  <div className="flex flex-col gap-6">
    <div className={hideHeader ? "hidden" : "flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between"}>
      <p className="font-display text-xl font-bold">{fields.title}</p>
      <p className="text-sm text-muted">
        Beklenen fiyat: <span className="font-display text-lg font-bold text-fg tabular-nums">{expectedPriceText(fields)}</span>
      </p>
    </div>
    <dl className="divide-y divide-line border-y border-line">
      {rows
        .filter(([key]) => String(fields[key]).trim() !== "")
        .map(([key, label]) => (
          <div key={key} className="grid gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4">
            <dt className="text-subtle">{label}</dt>
            <dd className="whitespace-pre-line">{String(fields[key])}</dd>
          </div>
        ))}
      <div className="grid gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4">
        <dt className="text-subtle">Kutu / fatura</dt>
        <dd>
          Kutu {fields.hasBox ? "var" : "yok"} · Fatura {fields.hasInvoice ? "var" : "yok"}
        </dd>
      </div>
      {trade && (
        <div className="grid gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4">
          <dt className="text-subtle">Takas istenen ilan</dt>
          <dd>
            {trade.listingTitle} · {formatPrice(trade.listingPrice)}
          </dd>
        </div>
      )}
    </dl>
    {zoomable && photos.length > 0 && (
      <div>
        <p className="mb-3 text-sm text-subtle">{photos.length} fotoğraf · büyütmek için birine dokun</p>
        <PhotoGallery photos={photos} title={fields.title} />
      </div>
    )}
    {!zoomable && photos.length > 0 && (
      <div>
        <p className="text-sm text-subtle">{photos.length} fotoğraf</p>
        <ul className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {photos.map((photo, index) => (
            <li key={photo.kind === "url" ? `${photo.src}-${index}` : photo.id} className="overflow-hidden rounded-lg border border-line">
              <PhotoView photo={photo} />
            </li>
          ))}
        </ul>
      </div>
    )}
  </div>
);

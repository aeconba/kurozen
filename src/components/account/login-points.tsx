"use client";

import { serverMode } from "@/lib/api";
import { useServerConfig } from "@/lib/server-config";

const points = {
  sms: [
    "Numarana SMS ile 6 haneli bir kod gelir; şifre yok.",
    "Tekliflerin ve parça taleplerin numarana bağlıdır; hangi cihazdan girersen gir görürsün.",
    "Teklifinin durumu değişince ya da aradığın parça gelince SMS ile haber veririz.",
  ],
  server: [
    "Numaran tekliflerine eklenir; seninle bu numaradan iletişime geçeriz.",
    "Teklif gönderince sana özel bir takip bağlantısı verilir; tekliflerini bu tarayıcıda ve o bağlantıyla görürsün.",
    "Şifre ya da doğrulama kodu yok.",
  ],
  demo: [
    "Numaran hesabının kimliğidir; aynı numarayla her girişte tekliflerini görürsün.",
    "Teklif göndermek ve durumunu takip etmek için giriş yeterli.",
    "Demo sürümde SMS gönderilmez, kod ekranda gösterilir.",
  ],
};

/** The login page's side notes; on the live site they depend on whether SMS sign-in is set up. */
export const LoginPoints = () => {
  const config = useServerConfig();
  // Until the live site says whether SMS is on, nothing is shown rather than the wrong promise.
  const list = !serverMode ? points.demo : config === null ? [] : config.sms ? points.sms : points.server;
  return (
    <ul className="mt-6 hidden max-w-sm flex-col gap-3 text-sm leading-relaxed text-muted sm:flex">
      {list.map((point) => (
        <li key={point} className="flex gap-3">
          <span aria-hidden className="mt-2 h-px w-3 shrink-0 bg-line-strong" />
          {point}
        </li>
      ))}
    </ul>
  );
};

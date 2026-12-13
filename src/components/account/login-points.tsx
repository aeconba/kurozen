"use client";

import { serverMode } from "@/lib/api";

const points = {
  login: [
    "Şifre yok: kayıtlı e-posta adresine 6 haneli bir giriş kodu gelir.",
    "Tekliflerin, taleplerin ve ilgilendiğin ilanlar hesabına bağlıdır; hangi cihazdan girersen gir görürsün.",
    "Teklifinin durumu değişince ya da aradığın parça gelince e-postayla haber veririz.",
  ],
  register: [
    "Adın, e-posta adresin ve telefon numaran yeterli; şifre yok.",
    "E-posta adresine gelen kodu yazınca hesabın açılır. Sonraki girişlerde yalnızca e-posta adresin ve kod yeter.",
    "Telefon numaran yalnızca ilan ve teklifler için seninle iletişime geçmek içindir; numarana reklam ya da kod gönderilmez.",
  ],
  demo: "Demo sürümde e-posta gönderilmez, kod ekranda gösterilir.",
};

/** The side notes of the sign-in and sign-up pages. */
export const LoginPoints = ({ mode }: { mode: "login" | "register" }) => {
  const list = serverMode ? points[mode] : [...points[mode], points.demo];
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

"use client";

import { Newspaper } from "lucide-react";
import { useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/api";
import type { Account, Session } from "@/lib/client-store";
import { Checkbox } from "../ui/field";
import { useToast } from "../ui/toast";

type Profile = Account & { notify: boolean; newsletter?: boolean };

/**
 * The blog newsletter, opt-in only: the box starts unticked and only the member ticks it. Each mail carries a stop
 * link. Shown in Hesabım and under blog posts, for signed-in members on the live site when customer mail is on.
 */
export const NewsletterSwitch = ({ session, compact = false }: { session: Session; compact?: boolean }) => {
  const toast = useToast();
  const [on, setOn] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    void apiGet<{ customer: Profile | null }>("customer/me")
      .catch(() => null)
      .then((answer) => live && setOn(answer?.customer?.newsletter === true));
    return () => {
      live = false;
    };
  }, []);

  const box = (
    <Checkbox
      name="bulten"
      checked={on === true}
      onChange={(next) => {
        if (on === null || saving) return;
        setSaving(true);
        setOn(next);
        apiPost<{ customer: Profile }>("customer/profile", { name: session.name, phone: session.phone, newsletter: next })
          .then(({ customer }) => {
            setOn(customer.newsletter === true);
            toast(customer.newsletter ? "Blog bültenine katıldın" : "Blog bülteninden çıktın");
          })
          .catch(() => {
            setOn(!next);
            toast("Kaydedilemedi. Tekrar dene.");
          })
          .finally(() => setSaving(false));
      }}
    >
      Yeni blog yazısı yayımlanınca bana e-postayla haber ver
    </Checkbox>
  );

  const note = (
    <p className="mt-3 pl-8 text-xs leading-relaxed text-subtle">
      İsteğe bağlıdır. Yalnızca yeni yazı duyurusu gider; her e-postada tek tıkla çıkma bağlantısı olur. İstediğin zaman buradan kapatabilirsin.
    </p>
  );

  if (compact) {
    return (
      <div className="rounded-2xl border border-line p-5 sm:p-6" data-testid="bulten">
        <p className="flex items-center gap-2 font-display text-base font-bold">
          <Newspaper className="size-4" aria-hidden />
          Yeni Yazılardan Haberdar Ol
        </p>
        <div className="mt-4">{box}</div>
        {note}
      </div>
    );
  }

  return (
    <section aria-labelledby="blog-bulteni" className="rounded-2xl border border-line p-5 sm:p-6" data-testid="bulten">
      <h2 id="blog-bulteni" className="eyebrow flex items-center gap-2">
        <Newspaper className="size-3.5" aria-hidden />
        Blog Bülteni
      </h2>
      <div className="mt-4">{box}</div>
      {note}
    </section>
  );
};

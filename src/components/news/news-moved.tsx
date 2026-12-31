"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { feedQuery, parseFeedQuery } from "@/lib/news-blog";

const target = (search: string) => {
  const { etiket } = parseFeedQuery(search);
  return `/blog/${feedQuery({ tab: "haberler", etiket, kategori: null })}`;
};

/** /haberler/ → /blog/?tur=haberler (keeping ?etiket=), for when the host's redirect is not there (local, demo). */
export const NewsMoved = () => {
  const router = useRouter();
  const params = useSearchParams();
  const href = target(`?${params.toString()}`);
  useEffect(() => {
    router.replace(href);
  }, [router, href]);
  return (
    <p className="mt-16 text-center text-sm text-muted">
      KurozenNews artık <Link href={href} className="font-medium text-fg underline underline-offset-4">Kurozen News&amp;Blog</Link> sayfasında.
    </p>
  );
};

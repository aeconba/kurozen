"use client";

import { Heart, ThumbsDown } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError, apiPost, errorText } from "@/lib/api";
import { nextReaction, POST_LIMITS, type BlogComment, type Reaction } from "@/lib/blog";
import { useSession } from "@/lib/client-store";
import { formatDate } from "@/lib/labels";
import { Button, ButtonLink } from "../ui/button";
import { cn } from "../ui/cn";
import { Notice } from "../ui/states";

/** Blog posts and news items share the same reactions and comments; only the routes and the id field differ. */
export type EngageKind = "post" | "news";

const routes = {
  post: { react: "blog/react", comment: "blog/comment", field: "postId" },
  news: { react: "news/react", comment: "news/comment", field: "newsId" },
} as const;

const signInHref = (here: string) => `/giris/?sonra=${encodeURIComponent(here)}`;

/**
 * Beğen and Beğenmedim for a signed-in customer: one reaction at a time, pressing it again takes it back.
 * Only likes are counted on the page; dislikes are for the panel.
 */
export const ReactionBar = ({
  kind,
  targetId,
  likes,
  mine,
  here,
  onChange,
}: {
  kind: EngageKind;
  targetId: string;
  likes: number;
  mine: Reaction | null;
  here: string;
  onChange: (likes: number, mine: Reaction | null) => void;
}) => {
  const { session } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const press = async (pressed: Reaction) => {
    setBusy(true);
    setError(null);
    try {
      const route = routes[kind];
      const result = await apiPost<{ likes: number; mine: Reaction | null }>(route.react, {
        [route.field]: targetId,
        value: nextReaction(mine, pressed),
      });
      onChange(result.likes, result.mine);
    } catch (caught) {
      setError(caught instanceof ApiError && caught.status === 401 ? "Tepki bırakmak için giriş yapmalısın." : errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  if (!session) {
    return (
      <div data-testid="tepkiler" className="flex flex-wrap items-center gap-3">
        <ButtonLink href={signInHref(here)} variant="secondary">
          <Heart className="size-4" aria-hidden />
          Beğenmek için giriş yap
        </ButtonLink>
        <span className="text-sm text-muted tabular-nums">{likes} beğeni</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <div data-testid="tepkiler" className="flex flex-wrap items-center gap-2">
        <Button variant={mine === "like" ? "primary" : "secondary"} onClick={() => press("like")} disabled={busy} aria-pressed={mine === "like"}>
          <Heart className={cn("size-4", mine === "like" && "fill-current")} aria-hidden />
          Beğen
        </Button>
        <Button variant={mine === "dislike" ? "primary" : "secondary"} onClick={() => press("dislike")} disabled={busy} aria-pressed={mine === "dislike"}>
          <ThumbsDown className={cn("size-4", mine === "dislike" && "fill-current")} aria-hidden />
          Beğenmedim
        </Button>
        <span className="ml-1 text-sm text-muted tabular-nums" aria-live="polite">
          {likes} beğeni
        </span>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
};

const CommentForm = ({ kind, targetId, onSent, here }: { kind: EngageKind; targetId: string; onSent: (comment: BlogComment) => void; here: string }) => {
  const { session } = useSession();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (!session) {
    return (
      <div className="rounded-xl border border-dashed border-line-strong p-6 text-center">
        <p className="text-sm text-muted">Yorum yazmak için Kurozen hesabınla giriş yap.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <ButtonLink href={signInHref(here)}>Giriş Yap</ButtonLink>
          <ButtonLink href={`/kayit/?sonra=${encodeURIComponent(here)}`} variant="secondary">Hesap Oluştur</ButtonLink>
        </div>
      </div>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length < POST_LIMITS.commentMin) {
      setError("Yorumun en az 3 karakter olmalı.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const route = routes[kind];
      const result = await apiPost<{ comment: BlogComment }>(route.comment, { [route.field]: targetId, text: text.trim() });
      onSent(result.comment);
      setText("");
      setSent(true);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label htmlFor="yorum" className="text-sm font-semibold">
        Yorumun <span className="font-normal text-muted">({session.name} olarak)</span>
      </label>
      <textarea
        id="yorum"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setSent(false);
          setError(null);
        }}
        maxLength={POST_LIMITS.comment}
        rows={4}
        className="w-full rounded-lg border border-line bg-canvas px-3.5 py-3 text-[15px] leading-relaxed outline-none transition-colors focus:border-fg"
        placeholder={kind === "news" ? "Haber hakkında düşünceni yaz" : "Düşünceni, sorunu ya da deneyimini yaz"}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-subtle">Yorumlar onaylandıktan sonra yayınlanır. {text.length}/{POST_LIMITS.comment}</p>
        <Button type="submit" disabled={busy}>
          {busy ? "Gönderiliyor…" : "Yorumu Gönder"}
        </Button>
      </div>
      {error && <Notice tone="danger" live>{error}</Notice>}
      {sent && <Notice tone="ok" live>Yorumun alındı. Onaylandığında herkes görebilecek.</Notice>}
    </form>
  );
};

/** The comments under a post or a news item: published ones for everyone, the customer's own waiting ones marked. */
export const Comments = ({
  kind,
  targetId,
  comments,
  here,
  onSent,
}: {
  kind: EngageKind;
  targetId: string;
  comments: BlogComment[];
  here: string;
  onSent: (comment: BlogComment) => void;
}) => {
  const published = comments.filter((comment) => comment.status === "yayinda");
  return (
    <section aria-labelledby="yorumlar" className="mt-12 scroll-mt-24">
      <h2 id="yorumlar" className="scroll-mt-24 font-display text-2xl font-bold tracking-tight">
        Yorumlar <span className="text-muted tabular-nums">({published.length})</span>
      </h2>
      {comments.length > 0 ? (
        <ul className="mt-6 flex flex-col divide-y divide-line">
          {comments.map((comment) => (
            <li key={comment.id} className="py-5">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="flex size-8 items-center justify-center rounded-full bg-raised font-display text-xs font-bold" aria-hidden>
                  {comment.name.charAt(0)}
                </span>
                <span className="font-semibold">{comment.name}</span>
                <span className="text-subtle">· {formatDate(comment.createdAt)}</span>
                {comment.status === "bekliyor" && (
                  <span className="rounded-full border border-line-strong px-2 py-0.5 text-xs text-muted">Onay bekliyor</span>
                )}
              </p>
              <p className="mt-2 whitespace-pre-line pl-10 text-[15px] leading-relaxed">{comment.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted">Henüz yorum yok. İlk yorumu sen yaz.</p>
      )}
      <div className="mt-8">
        <CommentForm kind={kind} targetId={targetId} here={here} onSent={onSent} />
      </div>
    </section>
  );
};

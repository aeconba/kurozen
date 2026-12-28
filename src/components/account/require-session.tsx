"use client";

import { LogIn } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { apiGet, serverMode } from "@/lib/api";
import { useSession, type Session } from "@/lib/client-store";
import { clearDemoSession } from "@/lib/sign-out";
import { EmptyState, LoadingBlock } from "../ui/states";
import { SignInActions, SignInNote, signInText, useReturnPath } from "./sign-in-prompt";

let checked = false;

/**
 * Live site: the sign-in shown here is kept in this browser, so once per page load the server is asked whether it
 * still holds the session. A deleted or banned account, or one signed out elsewhere, is signed out here too.
 */
const useServerSessionCheck = (signedIn: boolean) => {
  useEffect(() => {
    if (!serverMode || !signedIn || checked) return;
    checked = true;
    apiGet<{ customer: unknown }>("customer/me")
      .then((answer) => {
        if (answer.customer === null) clearDemoSession();
      })
      .catch(() => undefined);
  }, [signedIn]);
};

/**
 * Renders children only for a signed-in visitor; otherwise offers the login page and returns here after.
 * `compact`: inside a dialog or card that has its own heading, so the request is a sentence, not a second heading.
 */
export const RequireSession = ({
  children,
  title = "Devam etmek için giriş yap",
  text = signInText,
  compact = false,
}: {
  children: (session: Session) => ReactNode;
  title?: string;
  text?: string;
  compact?: boolean;
}) => {
  const { ready, session } = useSession();
  useServerSessionCheck(Boolean(session));
  if (!ready) return <LoadingBlock rows={2} />;
  if (!session) return compact ? <SignInNote title={title} text={text} /> : <SignInPage title={title} text={text} />;
  return <>{children(session)}</>;
};

const SignInPage = ({ title, text }: { title: string; text: string }) => {
  const back = useReturnPath();
  return (
    <EmptyState icon={LogIn} title={title} action={<SignInActions back={back} />}>
      {text}
    </EmptyState>
  );
};

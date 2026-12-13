"use client";

import { Suspense } from "react";
import { serverMode } from "@/lib/api";
import { BuildView } from "../builds/build-view";
import { SellerOfferView } from "../offers/seller-offer-view";
import { LoadingBlock } from "../ui/states";
import { AccountDashboard } from "./account-dashboard";
import { RequireSession } from "./require-session";

export const AccountView = () => (
  <RequireSession title="Hesabını görmek için giriş yap" text="Tekliflerini, taleplerini ve ilgilendiğin ilanları görmek için e-postanla giriş yap.">
    {(session) => <AccountDashboard session={session} />}
  </RequireSession>
);

export const AccountOfferView = () =>
  serverMode ? (
    // The server build opens an offer with its private key (kept in this browser or in the link), not a login.
    <Suspense fallback={<LoadingBlock />}>
      <SellerOfferView session={null} />
    </Suspense>
  ) : (
  <RequireSession title="Teklifini görmek için giriş yap">
    {(session) => (
      <Suspense fallback={<LoadingBlock />}>
        <SellerOfferView session={session} />
      </Suspense>
    )}
  </RequireSession>
);

export const AccountBuildView = () =>
  serverMode ? (
    // Like an offer: the server build opens a build request with its private key, not a login.
    <Suspense fallback={<LoadingBlock />}>
      <BuildView session={null} />
    </Suspense>
  ) : (
    <RequireSession title="Talebini görmek için giriş yap">
      {(session) => (
        <Suspense fallback={<LoadingBlock />}>
          <BuildView session={session} />
        </Suspense>
      )}
    </RequireSession>
  );

"use client";

import { Suspense } from "react";
import { SellerOfferView } from "../offers/seller-offer-view";
import { LoadingBlock } from "../ui/states";
import { AccountDashboard } from "./account-dashboard";
import { RequireSession } from "./require-session";

export const AccountView = () => (
  <RequireSession title="Hesabını görmek için giriş yap" text="Tekliflerini ve durumlarını görmek için telefon numaranla giriş yap.">
    {(session) => <AccountDashboard session={session} />}
  </RequireSession>
);

export const AccountOfferView = () => (
  <RequireSession title="Teklifini görmek için giriş yap">
    {(session) => (
      <Suspense fallback={<LoadingBlock />}>
        <SellerOfferView session={session} />
      </Suspense>
    )}
  </RequireSession>
);

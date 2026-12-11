"use client";

import { RequireSession } from "../account/require-session";
import { OfferForm } from "./offer-form";

export const NewOfferView = () => (
  <RequireSession
    title="Teklif oluşturmak için giriş yap"
    text="Teklifini hesabından takip edebilmen için telefon numaranla giriş yapman gerekiyor."
  >
    {(session) => <OfferForm session={session} />}
  </RequireSession>
);

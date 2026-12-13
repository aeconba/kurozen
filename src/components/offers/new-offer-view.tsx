"use client";

import { RequireSession } from "../account/require-session";
import { OfferForm } from "./offer-form";

export const NewOfferView = () => (
  <RequireSession
    title="Teklif oluşturmak için giriş yap"
    text="Teklifini hesabından takip edebilmen için giriş yapman gerekiyor. Hesabın yoksa bir dakikada kayıt olabilirsin."
  >
    {(session) => <OfferForm session={session} />}
  </RequireSession>
);

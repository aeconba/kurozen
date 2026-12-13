"use client";

import { useState } from "react";
import { serverMode } from "@/lib/api";
import { emailChoiceError, readEmailProof, type EmailChoice } from "@/lib/email-proof";
import { useServerConfig } from "@/lib/server-config";
import { Checkbox, Field } from "./ui/field";
import { inputClass } from "./ui/styles";

export const noEmail: EmailChoice = { wanted: false, email: "" };

/** True when the forms offer the e-mail box: server build, mail configured and switched on in the panel. */
export const useCustomerMail = () => {
  const config = useServerConfig();
  return serverMode && config?.mail === true;
};

/**
 * "Gelişmeleri e-postayla da bildir": optional, never ticked in advance, and absent unless customer e-mail is on.
 * Ticking it opens the address field, filled with the address this browser already confirmed.
 */
export const EmailOptIn = ({
  value,
  onChange,
  attempted = false,
}: {
  value: EmailChoice;
  onChange: (value: EmailChoice) => void;
  /** The form was submitted once: show the address error without waiting for a blur. */
  attempted?: boolean;
}) => {
  const on = useCustomerMail();
  const [blurred, setBlurred] = useState(false);
  if (!on) return null;
  const error = attempted || blurred ? emailChoiceError(value) : undefined;
  return (
    <div className="flex flex-col gap-3">
      <Checkbox
        checked={value.wanted}
        onChange={(wanted) => onChange({ wanted, email: wanted && value.email === "" ? (readEmailProof()?.email ?? "") : value.email })}
      >
        Gelişmeleri e-postayla da bildir
        <span className="block text-xs text-subtle">
          İsteğe bağlı. Yalnızca bu kayıtla ilgili gelişmeler için kullanılır; her e-postada durdurma bağlantısı bulunur.
        </span>
      </Checkbox>
      {value.wanted && (
        <Field label="E-posta adresin" hint="İlk seferde adresine bir doğrulama bağlantısı gelir." error={error} className="pl-8">
          {(props) => (
            <input
              {...props}
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={190}
              value={value.email}
              onChange={(event) => onChange({ ...value, email: event.target.value })}
              onBlur={() => setBlurred(true)}
              className={inputClass(Boolean(error))}
            />
          )}
        </Field>
      )}
    </div>
  );
};

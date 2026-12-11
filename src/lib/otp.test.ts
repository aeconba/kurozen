import { beforeEach, describe, expect, it } from "vitest";
import { OTP_MAX_ATTEMPTS, OTP_TTL_MS, requestDemoCode, verifyDemoCode } from "./otp";

describe("demo verification code", () => {
  beforeEach(() => sessionStorage.clear());

  it("verifies the code issued for the same number", () => {
    const { code } = requestDemoCode("5321234567", 1_000);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyDemoCode("5321234567", code, 2_000)).toBe("ok");
    // A code works only once.
    expect(verifyDemoCode("5321234567", code, 3_000)).toBe("missing");
  });

  it("rejects a code for another number", () => {
    const { code } = requestDemoCode("5321234567", 1_000);
    expect(verifyDemoCode("5559998877", code, 2_000)).toBe("missing");
  });

  it("expires codes", () => {
    const { code } = requestDemoCode("5321234567", 1_000);
    expect(verifyDemoCode("5321234567", code, 1_000 + OTP_TTL_MS + 1)).toBe("expired");
  });

  it("locks after too many wrong attempts", () => {
    const { code } = requestDemoCode("5321234567", 1_000);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < OTP_MAX_ATTEMPTS - 1; i += 1) {
      expect(verifyDemoCode("5321234567", wrong, 2_000)).toBe("wrong");
    }
    expect(verifyDemoCode("5321234567", wrong, 2_000)).toBe("locked");
    expect(verifyDemoCode("5321234567", code, 2_000)).toBe("missing");
  });
});

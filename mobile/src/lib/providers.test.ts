import { describe, expect, test } from "bun:test";

import { findMobileProvider, MOBILE_PROVIDERS } from "@/features/accounts/providers";

// Test pure helpers without loading native Expo bridge module.
describe("mobile core helpers", () => {
  test("provider catalog includes common presets and generic IMAP/SMTP fallback", () => {
    expect(MOBILE_PROVIDERS.length).toBeGreaterThanOrEqual(4);
    const icloud = findMobileProvider("icloud");
    expect(icloud.servers?.imap.host).toBe("imap.mail.me.com");
    expect(icloud.servers?.smtp.port).toBe(587);

    const yahoo = findMobileProvider("yahoo");
    expect(yahoo.servers?.imap.host).toBe("imap.mail.yahoo.com");
    expect(yahoo.servers?.smtp.host).toBe("smtp.mail.yahoo.com");

    const yandex = findMobileProvider("yandex");
    expect(yandex.servers?.imap.host).toBe("imap.yandex.com");
    expect(yandex.servers?.smtp.host).toBe("smtp.yandex.com");

    const generic = findMobileProvider(null);
    expect(generic.id).toBeNull();
    expect(generic.servers).toBeUndefined();
  });
});

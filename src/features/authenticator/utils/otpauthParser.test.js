import assert from "node:assert/strict";
import test from "node:test";
import {
    encodeBytesToBase32,
    formatBase32Groups,
    formatOtpCode,
    normalizeBase32Secret,
    parseAuthenticatorPayload,
    parseGoogleMigrationUri,
    parseStandardOtpauthUri,
} from "./otpauthParser.js";

const encodeVarint = (num) => {
    const out = [];
    let n = num;
    while (n >= 0x80) {
        out.push((n & 0x7f) | 0x80);
        n >>>= 7;
    }
    out.push(n);
    return out;
};

const encodeBytesField = (fieldNo, bytes) => [
    ...encodeVarint((fieldNo << 3) | 2),
    ...encodeVarint(bytes.length),
    ...bytes,
];

const encodeStringField = (fieldNo, text) =>
    encodeBytesField(fieldNo, [...new TextEncoder().encode(text)]);

const encodeVarintField = (fieldNo, value) => [
    ...encodeVarint((fieldNo << 3) | 0),
    ...encodeVarint(value),
];

test("standard otpauth URI and bare Base32 secret parse cleanly", () => {
    assert.equal(
        normalizeBase32Secret("jbsw y3dp-ehpk 3pxp===="),
        "JBSWY3DPEHPK3PXP",
    );
    assert.equal(formatBase32Groups("JBSWY3DPEHPK3PXP"), "JBSW Y3DP EHPK 3PXP");
    assert.equal(formatOtpCode("287082"), "287 082");

    const parsed = parseStandardOtpauthUri(
        "otpauth://totp/GitHub:dev%40dinqor.cn?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&algorithm=SHA256&digits=8&period=30",
    );
    assert.deepEqual(parsed.account, {
        issuer: "GitHub",
        accountName: "dev@lyraora.com",
        secret: "JBSWY3DPEHPK3PXP",
        algorithm: "SHA256",
        digits: 8,
        period: 30,
    });

    const bare = parseAuthenticatorPayload("jbsw y3dp ehpk 3pxp");
    assert.equal(bare.bareSecret, "JBSWY3DPEHPK3PXP");
});

test("Google Authenticator otpauth-migration protobuf payload decodes multiple accounts and skips HOTP", () => {
    const rawSecret1 = new Uint8Array([
        0x48, 0x65, 0x6c, 0x6c, 0x6f, 0x21, 0xde, 0xad, 0xbe, 0xef,
    ]);
    const rawSecret2 = new TextEncoder().encode("12345678901234567890");

    const otp1 = [
        ...encodeBytesField(1, rawSecret1),
        ...encodeStringField(2, "Google:alice@gmail.com"),
        ...encodeStringField(3, "Google"),
        ...encodeVarintField(4, 1), // SHA1
        ...encodeVarintField(5, 1), // 6 digits
        ...encodeVarintField(6, 2), // TOTP
    ];
    const otp2 = [
        ...encodeBytesField(1, rawSecret2),
        ...encodeStringField(2, "root@prod"),
        ...encodeStringField(3, "Aliyun"),
        ...encodeVarintField(4, 2), // SHA256
        ...encodeVarintField(5, 2), // 8 digits
        ...encodeVarintField(6, 2), // TOTP
    ];
    const hotpEntry = [
        ...encodeBytesField(1, rawSecret1),
        ...encodeStringField(2, "legacy-hotp"),
        ...encodeVarintField(6, 1), // HOTP -> should be skipped gracefully
    ];

    const migrationPayload = new Uint8Array([
        ...encodeBytesField(1, otp1),
        ...encodeBytesField(1, otp2),
        ...encodeBytesField(1, hotpEntry),
        ...encodeVarintField(2, 1), // version = 1
        ...encodeVarintField(3, 1), // batch_size = 1
    ]);

    const base64Data = btoa(String.fromCharCode(...migrationPayload));
    const uri = `otpauth-migration://offline?data=${encodeURIComponent(base64Data)}`;

    const decoded = parseGoogleMigrationUri(uri);
    assert.equal(decoded.error, undefined);
    assert.equal(decoded.skippedHotpCount, 1);
    assert.equal(decoded.accounts.length, 2);
    assert.deepEqual(decoded.accounts[0], {
        issuer: "Google",
        accountName: "alice@gmail.com",
        secret: encodeBytesToBase32(rawSecret1),
        algorithm: "SHA1",
        digits: 6,
        period: 30,
    });
    assert.deepEqual(decoded.accounts[1], {
        issuer: "Aliyun",
        accountName: "root@prod",
        secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
        algorithm: "SHA256",
        digits: 8,
        period: 30,
    });
});

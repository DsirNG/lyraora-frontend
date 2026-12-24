import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SmsReceivePage from "./SmsReceivePage";

const toastMock = {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
};

vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => toastMock,
}));

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key, opts) => {
            if (opts && typeof opts === "object") {
                return `${key}:${JSON.stringify(opts)}`;
            }
            return key;
        },
        i18n: { language: "zh" },
    }),
}));

const httpGetMock = vi.fn();
const httpPostMock = vi.fn();
const getPointsOverviewMock = vi.fn();

vi.mock("@api", () => ({
    default: {
        get: (...args) => httpGetMock(...args),
        post: (...args) => httpPostMock(...args),
    },
    isRequestCancelled: () => false,
}));

vi.mock("@features/account", () => ({
    getPointsOverview: (...args) => getPointsOverviewMock(...args),
}));

async function chooseService(name = /Telegram/) {
    fireEvent.click(await screen.findByRole("button", { name }));
}

describe("SmsReceivePage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getPointsOverviewMock.mockResolvedValue({ balance: 125500 });
    });

    it("renders disabled state when HeroSMS config is disabled", async () => {
        httpGetMock.mockImplementation((url) => {
            if (url === "/api/sms/config") {
                return Promise.resolve({
                    enabled: false,
                    pointsPerUsd: 70,
                    verificationTypes: ["sms"],
                    durations: [24],
                });
            }
            if (url === "/api/sms/activations") {
                return Promise.resolve({ data: [] });
            }
            return Promise.resolve({});
        });

        render(<SmsReceivePage />);

        expect(await screen.findByText("smsReceive.disabledTitle")).toBeInTheDocument();
    });

    it("pairs brands and regions with names when the country catalogue is unavailable", async () => {
        httpGetMock.mockImplementation(async (url) => {
            if (url === "/api/sms/config") return { enabled: true };
            if (url === "/api/sms/countries") throw new Error("offline");
            if (url !== "/api/sms/offers") return [];
            return [41, 31, 188, 33, 151].map((country) => ({ country, price: 1, count: 8 }));
        });
        render(<SmsReceivePage />);
        const telegram = await screen.findByRole("button", { name: /Telegram/ });
        expect(telegram.querySelector("use").getAttribute("href")).toMatch(/#tg$/);
        fireEvent.click(telegram);
        for (const [region, iso] of [["喀麦隆", "CM"], ["南非", "ZA"], ["巴勒斯坦", "PS"], ["哥伦比亚", "CO"], ["智利", "CL"]]) {
            const row = await screen.findByRole("button", { name: new RegExp(region) });
            expect(row.querySelector("use").getAttribute("href")).toContain(`#${iso}`);
        }
        fireEvent.change(screen.getByRole("searchbox"), { target: { value: "Cameroon" } });
        expect(screen.getByText(/喀麦隆/)).toBeInTheDocument();
        expect(screen.queryByText(/南非/)).not.toBeInTheDocument();
    });

    it("queries only the chosen service, ignores stale quotes and filters regions locally", async () => {
        const pending = Promise.withResolvers();
        httpGetMock.mockImplementation(async (url, params) => {
            if (url === "/api/sms/config") return { enabled: true };
            if (url === "/api/sms/countries") return [{ id: 39, name: "Argentina" }];
            if (url !== "/api/sms/offers") return [];
            if (params.services === "tg") return pending.promise;
            return [
                { service: "dr", country: 39, price: 1, count: 3 },
                { service: "dr", country: 0, price: 2, count: 4 },
            ];
        });
        render(<SmsReceivePage />);
        expect(await screen.findByRole("searchbox", { name: "smsReceive.searchService" })).toBeInTheDocument();
        const requests = () => httpGetMock.mock.calls.filter(([url]) => url === "/api/sms/offers");
        expect(requests()).toHaveLength(0);
        await chooseService();
        fireEvent.click(screen.getByText("smsReceive.changeService"));
        await chooseService(/OpenAI/);
        expect(await screen.findByText(/Argentina/)).toBeInTheDocument();
        expect(requests()[1][1]).toEqual({ provider: "herosms", verificationType: "sms", services: "dr" });
        await act(async () => pending.resolve([{ service: "tg", country: 187, price: 1 }]));
        expect(screen.getAllByRole("button", { name: /smsReceive.stockLabel/ })).toHaveLength(2);
        fireEvent.change(screen.getByRole("searchbox"), { target: { value: "argent" } });
        expect(screen.getByText(/Argentina/)).toBeInTheDocument();
        expect(screen.getAllByRole("button", { name: /smsReceive.stockLabel/ })).toHaveLength(1);
        expect(requests()).toHaveLength(2);
    });

    it("keeps HeroSMS checkout scoped to the chosen country when switching verification", async () => {
        httpGetMock.mockImplementation(async (url, params) => {
            if (url === "/api/sms/config") return { enabled: true, verificationTypes: ["sms", "voice"] };
            if (url !== "/api/sms/offers") return [];
            const other = { service: "dr", country: 39, price: 1, count: 8 };
            if (params.verificationType === "voice") return [other];
            return [other, { service: "dr", country: 0, price: 2, count: 4 }];
        });
        render(<SmsReceivePage />);
        fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "openai" } });
        expect(screen.queryByText(/Telegram/)).not.toBeInTheDocument();
        await chooseService(/OpenAI/);
        fireEvent.click(await screen.findByRole("button", { name: /#0/ }));
        fireEvent.click(screen.getByRole("radio", { name: /voice/ }));
        expect(await screen.findByText("smsReceive.noVerificationOffer")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /smsReceive.getNumber/ })).not.toBeInTheDocument();
        fireEvent.click(screen.getByText("smsReceive.changeRegion"));
        expect(await screen.findByRole("button", { name: /#39/ })).toBeInTheDocument();
        expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    });

    it.each([true, false])("charges the quote and only refunds before receipt (code received %s)", async (received) => {
        const storedActivations = [];
        let balanceMilli = 125500;
        getPointsOverviewMock.mockImplementation(() => Promise.resolve({ balance: balanceMilli }));

        httpGetMock.mockImplementation((url) => {
            if (url === "/api/sms/config") {
                return Promise.resolve({
                    enabled: true,
                    pointsPerUsd: 70,
                    verificationTypes: ["sms", "call", "voice"],
                    durations: [24],
                });
            }
            if (url === "/api/sms/activations") {
                return Promise.resolve({ data: [...storedActivations] });
            }
            if (url === "/api/sms/offers") {
                return Promise.resolve({
                    data: {
                        tg: {
                            187: {
                                prices: { default: 0.1234 },
                                counts: { total: 88 },
                            },
                        },
                    },
                });
            }
            if (url === "/api/sms/activations/act-101") {
                const updated = {
                    id: "act-101",
                    service: "tg",
                    country: 187,
                    phone: "12025550199",
                    price: 0.1234,
                    costMilli: 8638,
                    status: 6,
                    smsCode: "739201",
                    smsText: "Telegram code: 739201",
                    createdAt: "2026-12-24T09:50:00Z",
                };
                storedActivations[0] = updated;
                return Promise.resolve(updated);
            }
            return Promise.resolve({});
        });

        httpPostMock.mockImplementation((url) => {
            if (url === "/api/sms/activations") {
                balanceMilli = 116862;
                const created = {
                    id: "act-101",
                    service: "tg",
                    country: 187,
                    phone: "12025550199",
                    price: 0.1234,
                    costMilli: 8638,
                    status: 4,
                    smsCode: "",
                    smsText: "",
                    createdAt: "2026-12-24T09:50:00Z",
                };
                storedActivations.unshift(created);
                return Promise.resolve({ data: [created] });
            }
            if (url === "/api/sms/activations/act-101/cancel") {
                balanceMilli = 125500;
                const cancelled = { ...storedActivations[0], status: 8 };
                storedActivations[0] = cancelled;
                return Promise.resolve(cancelled);
            }
            return Promise.resolve({});
        });

        render(<SmsReceivePage />);

        await chooseService();
        // Balance (125.5) and dynamic points price (ceil(0.1234 * 70 * 1000) / 1000 = 8.638)
        expect(await screen.findByText("125.5")).toBeInTheDocument();
        expect(
            await screen.findByText('smsReceive.pointsAmount:{"points":"8.638"}'),
        ).toBeInTheDocument();
        expect(
            screen.getByText('smsReceive.stockLabel:{"count":88}'),
        ).toBeInTheDocument();

        expect(screen.queryByRole("radio")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /smsReceive.getNumber/ })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /#187/ }));
        expect(screen.getAllByRole("radio")).toHaveLength(3);
        expect(httpPostMock).not.toHaveBeenCalled();

        // Buy number with required maxPrice (raw USD) & requestId (UUID)
        fireEvent.click(screen.getByRole("button", { name: /smsReceive\.getNumber/ }));

        expect(await screen.findByText("12025550199")).toBeInTheDocument();
        expect(httpPostMock).toHaveBeenCalledWith(
            "/api/sms/activations",
            expect.objectContaining({
                service: "tg",
                country: 187,
                amount: 1,
                verificationType: "sms",
                maxPrice: 0.1234,
                requestId: expect.stringMatching(/^[A-Za-z0-9_-]{8,96}$/),
            }),
            { _silent: true },
        );
        expect(await screen.findByText("116.862")).toBeInTheDocument();

        expect(screen.getByText("smsReceive.heroNotice")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "smsReceive.finish" })).toBeNull();
        if (received) {
            fireEvent.click(screen.getByRole("button", { name: /smsReceive\.checkCode/ }));
            expect(await screen.findByText("739201")).toBeInTheDocument();
            expect(screen.getByText("smsReceive.noRefund")).toBeInTheDocument();
            expect(screen.queryByRole("button", { name: /smsReceive\.cancel/ })).toBeNull();
            return;
        }

        // Cancel order & verify refunded balance refreshes
        fireEvent.click(screen.getByRole("button", { name: /smsReceive\.cancel/ }));
        fireEvent.click(await screen.findByRole("button", { name: "smsReceive.cancelConfirmAction" }));

        await waitFor(() => {
            expect(httpPostMock).toHaveBeenCalledWith(
                "/api/sms/activations/act-101/cancel",
                {},
                { _silent: true },
            );
            expect(screen.getByText("125.5")).toBeInTheDocument();
        });
    });

    it("handles 402 insufficient points with recharge guidance and reuses requestId on 503 retry", async () => {
        const onOpenRecharge = vi.fn();
        let buyAttempts = 0;

        httpGetMock.mockImplementation((url) => {
            if (url === "/api/sms/config") {
                return Promise.resolve({
                    enabled: true,
                    pointsPerUsd: 70,
                    verificationTypes: ["sms"],
                    durations: [24],
                });
            }
            if (url === "/api/sms/activations") return Promise.resolve({ data: [] });
            if (url === "/api/sms/offers") {
                return Promise.resolve({
                    data: {
                        tg: {
                            187: { prices: { default: 0.5 }, counts: { total: 10 } },
                        },
                    },
                });
            }
            return Promise.resolve({});
        });

        httpPostMock.mockImplementation((url) => {
            if (url === "/api/sms/activations") {
                buyAttempts += 1;
                if (buyAttempts === 1) {
                    return Promise.reject({ response: { status: 503, data: { message: "busy" } } });
                }
                if (buyAttempts === 2) {
                    return Promise.reject({ response: { status: 402, data: { message: "insufficient" } } });
                }
            }
            return Promise.resolve({});
        });

        render(<SmsReceivePage onOpenRecharge={onOpenRecharge} />);
        await chooseService();

        expect(
            await screen.findByText('smsReceive.pointsAmount:{"points":"35"}'),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /#187/ }));
        // 1st attempt -> 503: notifies to reconcile & keeps requestId
        fireEvent.click(screen.getByRole("button", { name: /smsReceive\.getNumber/ }));
        await waitFor(() => {
            expect(toastMock.error).toHaveBeenCalledWith("smsReceive.reconcileBeforeRetry");
        });
        const firstRequestId = httpPostMock.mock.calls[0][1].requestId;

        // 2nd attempt -> reuses exact same requestId, receives 402 and prompts recharge
        fireEvent.click(screen.getByRole("button", { name: /smsReceive\.getNumber/ }));
        await waitFor(() => {
            expect(httpPostMock).toHaveBeenCalledTimes(2);
            expect(httpPostMock.mock.calls[1][1].requestId).toBe(firstRequestId);
            expect(toastMock.error).toHaveBeenCalledWith("smsReceive.insufficientPoints");
        });

        // Confirm recharge dialog triggers onOpenRecharge
        fireEvent.click(await screen.findByRole("button", { name: "smsReceive.goRecharge" }));
        expect(onOpenRecharge).toHaveBeenCalledTimes(1);
    });

    it("searches the full service list and uses the Bee catalogue code for pricing and checkout", async () => {
        httpGetMock.mockImplementation(async (url, params) => {
            if (url === "/api/sms/config") return {
                enabled: true, pointsPerUsd: 70,
                providers: [{ id: "herosms", enabled: true }, { id: "bee", enabled: true }],
            };
            if (url === "/api/sms/services") return { data: params.provider === "bee"
                ? [{ code: "openai", name: "OpenAI/ChatGPT" }, { code: "m2w", name: "Mail2World" }]
                : [...Array.from({ length: 80 }, (_, i) => ({
                    code: "a" + String.fromCharCode(97 + Math.floor(i / 26), 97 + i % 26), name: "App " + i,
                })), { code: "acz", name: "ZetaApp" }] };
            if (url === "/api/sms/offers") return [{ country: 41, service: "openai", price: 0.2, count: 5 }];
            return [];
        });
        httpPostMock.mockResolvedValue({ data: [] });
        render(<SmsReceivePage />);
        await screen.findByText(/App 10/);
        fireEvent.change(screen.getByRole("searchbox"), { target: { value: "ZetaApp" } });
        const zeta = screen.getByRole("button", { name: /ZetaApp/ });
        const logo = zeta.querySelector("img");
        expect(logo.src).toContain("/service/acz0.webp");
        fireEvent.error(logo);
        expect(zeta.querySelector("img")).toBeNull();
        expect(zeta).toHaveTextContent("ZetaApp");
        fireEvent.click(screen.getByRole("tab", { name: /Bee-SMS/ }));
        await chooseService(/OpenAI/);
        expect(screen.queryByText(/smsReceive.pointsRateNotice/)).not.toBeInTheDocument();
        fireEvent.click(await screen.findByRole("button", { name: /smsReceive.getNumber/ }));
        expect(httpGetMock).toHaveBeenCalledWith("/api/sms/offers",
            { provider: "bee", verificationType: "sms", services: "openai" }, { _silent: true });
        expect(httpPostMock).toHaveBeenCalledWith("/api/sms/activations",
            expect.objectContaining({ provider: "bee", service: "openai", country: 41 }), { _silent: true });
    });

    it("switches to the Bee tab for SMS-only quotes and hides unsupported order actions without losing the active order", async () => {
        httpGetMock.mockImplementation((url) => {
            if (url === "/api/sms/config") {
                return Promise.resolve({
                    enabled: true,
                    pointsPerUsd: 70,
                    markupPercent: 0,
                    verificationTypes: ["sms", "call", "voice"],
                    durations: [24],
                    providers: [
                        { id: "herosms", enabled: true, verificationTypes: ["sms", "call", "voice"] },
                        { id: "bee", enabled: true, verificationTypes: ["sms"] },
                    ],
                });
            }
            if (url === "/api/sms/activations") return Promise.resolve({ data: [] });
            if (url === "/api/sms/services") return Promise.resolve({ data: [{ code: "tg", name: "Telegram" }] });
            if (url === "/api/sms/countries") {
                return Promise.resolve({ data: [{ id: 187, name: "美国", nameEn: "USA" }] });
            }
            if (url === "/api/sms/offers") {
                return Promise.resolve({
                    data: [{ service: "tg", country: 187, price: 0.2, count: 500 }],
                });
            }
            return Promise.resolve({});
        });

        httpPostMock.mockImplementation((url, body) => {
            if (url === "/api/sms/activations" && body.provider === "bee") {
                return Promise.resolve({
                    data: [
                        {
                            id: "bee_9901",
                            provider: "bee",
                            createdAt: new Date(Date.now() - 28500).toISOString(),
                            expiresAt: new Date(Date.now() + 900000).toISOString(),
                            service: "tg",
                            country: 187,
                            phone: "15550009901",
                            price: 0.2,
                            costMilli: 14000,
                            status: 4,
                            smsCode: "",
                        },
                    ],
                });
            }
            return Promise.resolve({});
        });

        render(<SmsReceivePage />);

        await chooseService();
        expect(
            await screen.findByText('smsReceive.pointsAmount:{"points":"14"}'),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole("tab", { name: /Bee-SMS/ }));
        expect(screen.getByText("smsReceive.selectToQuery")).toBeInTheDocument();
        expect(httpGetMock.mock.calls.filter(([url]) => url === "/api/sms/offers")).toHaveLength(1);
        const picker = await screen.findByRole("combobox", { name: "smsReceive.chooseService" });
        expect(picker).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Telegram" }).querySelector("use")).toBeInTheDocument();
        await chooseService();
        expect(picker.querySelector("use").getAttribute("href")).toMatch(/#tg$/);
        expect(screen.queryByRole("radio")).not.toBeInTheDocument();

        await waitFor(() => {
            expect(httpGetMock).toHaveBeenCalledWith(
                "/api/sms/offers",
                { provider: "bee", verificationType: "sms", services: "tg" },
                { _silent: true },
            );
        });

        fireEvent.click(screen.getByRole("button", { name: /smsReceive\.getNumber/ }));

        expect(await screen.findByText("15550009901")).toBeInTheDocument();
        expect(httpPostMock).toHaveBeenCalledWith(
            "/api/sms/activations",
            expect.objectContaining({ provider: "bee", verificationType: "sms" }),
            { _silent: true },
        );
        // Bee orders must not show replace/prolong
        expect(screen.queryByRole("button", { name: "smsReceive.replace" })).toBeNull();
        expect(screen.queryByRole("button", { name: "smsReceive.prolong" })).toBeNull();
        expect(screen.getByText(/smsReceive.timeLeft/)).toBeInTheDocument();
        expect(screen.getByText("smsReceive.beeNotice")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /smsReceive.cancelIn/ })).toBeDisabled();
        expect(await screen.findByRole("button", { name: "smsReceive.cancel" }, { timeout: 3500 })).toBeEnabled();

        // Switching back to HeroSMS tab must keep the Bee order visible in the right panel
        fireEvent.click(screen.getByRole("tab", { name: /HeroSMS/ }));
        expect(screen.getByText("15550009901")).toBeInTheDocument();
    });

    it("offers number reuse (reactivate) on completed HeroSMS orders with duration options", async () => {
        const completed = {
            id: "h-77",
            provider: "herosms",
            service: "tg",
            country: 187,
            phone: "18765550077",
            price: 0.5,
            costMilli: 35000,
            status: 6,
            smsCode: "654321",
            createdAt: "2026-12-24T09:00:00Z",
        };

        httpGetMock.mockImplementation((url) => {
            if (url === "/api/sms/config") {
                return Promise.resolve({
                    enabled: true,
                    pointsPerUsd: 70,
                    verificationTypes: ["sms"],
                    durations: [24],
                });
            }
            if (url === "/api/sms/activations") return Promise.resolve({ data: [completed] });
            if (url === "/api/sms/activations/h-77/reactivate/options") {
                return Promise.resolve([
                    { duration: 24, price: 0.3 },
                    { duration: 72, price: 0.6 },
                ]);
            }
            return Promise.resolve({});
        });

        httpPostMock.mockImplementation((url, body) => {
            if (url === "/api/sms/activations/h-77/reactivate") {
                expect(body.duration).toBe(24);
                expect(body.requestId).toMatch(/^[A-Za-z0-9_-]{8,96}$/);
                return Promise.resolve({
                    ...completed,
                    status: 4,
                    smsCode: "",
                    costMilli: 21000,
                    durationHours: 24,
                });
            }
            return Promise.resolve({});
        });

        render(<SmsReceivePage />);

        fireEvent.click(await screen.findByRole("button", { name: "smsReceive.reactivate" }));
        fireEvent.click(await screen.findByRole("button", { name: "smsReceive.extendConfirm" }));

        await waitFor(() => {
            expect(httpPostMock).toHaveBeenCalledWith(
                "/api/sms/activations/h-77/reactivate",
                expect.objectContaining({ duration: 24 }),
                { _silent: true },
            );
        });
    });
});

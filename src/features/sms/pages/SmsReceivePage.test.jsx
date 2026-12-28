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

async function selectProvider(provider) {
    fireEvent.click(document.getElementById("sms-provider-select"));
    fireEvent.click(await screen.findByRole("option", { name: new RegExp(`smsReceive\\.providers\\.${provider}`) }));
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

        expect(screen.getByText("smsReceive.usageGuide.heroWindow")).toBeInTheDocument();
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
        expect(zeta.querySelector("img").src).toBe("https://cdn.simpleicons.org/zetaapp");
        fireEvent.error(zeta.querySelector("img"));
        expect(zeta.querySelector("img").src).toBe("https://icons.duckduckgo.com/ip3/zetaapp.com.ico");
        fireEvent.error(zeta.querySelector("img"));
        expect(zeta.querySelector("img")).toBeNull();
        expect(zeta).toHaveTextContent("ZetaApp");
        await selectProvider("bee");
        fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "Mail2World" } });
        const beeRow = await screen.findByRole("button", { name: /Mail2World/ });
        const beeLogo = beeRow.querySelector("img");
        expect(beeLogo.src).toContain("/service/m2w0.webp");
        fireEvent.error(beeLogo);
        expect(beeRow.querySelector("img").src).toContain("bee-sms.com/image/m2w.png");
        fireEvent.error(beeRow.querySelector("img"));
        expect(beeRow.querySelector("img").src).toBe("https://cdn.simpleicons.org/mail2world");
        fireEvent.error(beeRow.querySelector("img"));
        expect(beeRow.querySelector("img").src).toBe("https://icons.duckduckgo.com/ip3/mail2world.com.ico");
        fireEvent.error(beeRow.querySelector("img"));
        expect(beeRow.querySelector("img")).toBeNull();
        fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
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

        await selectProvider("bee");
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
        expect(screen.getByText("smsReceive.usageGuide.beeCancel")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /smsReceive.cancelIn/ })).toBeDisabled();
        expect(await screen.findByRole("button", { name: "smsReceive.cancel" }, { timeout: 3500 })).toBeEnabled();

        // Switching back to Pro Channel must keep the in-progress Economy order visible in the right panel
        await selectProvider("herosms");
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

    it("surfaces WRONG_MAX_PRICE minimum price, auto-refreshes offers, and applies floor for retry", async () => {
        httpGetMock.mockImplementation(async (url) => {
            if (url === "/api/sms/config") return { enabled: true, pointsPerUsd: 70 };
            if (url === "/api/sms/offers") return [{ service: "wa", country: 187, price: 1.5, count: 12 }];
            return [];
        });
        httpPostMock
            .mockRejectedValueOnce({
                response: {
                    status: 422,
                    data: {
                        code: 422,
                        message: "当前号码最低价已涨至 129.5 积分，请重新查询报价",
                        data: { code: "WRONG_MAX_PRICE", minPriceUsd: 1.85, minPricePoints: 129.5 },
                    },
                },
            })
            .mockResolvedValueOnce({
                data: [{ id: "act-new", service: "wa", country: 187, phone: "12025550100", status: 4, costMilli: 129500 }],
            });

        render(<SmsReceivePage />);
        await chooseService(/WhatsApp/);
        fireEvent.click(await screen.findByRole("button", { name: /#187/ }));
        fireEvent.click(await screen.findByRole("button", { name: /smsReceive.getNumber/ }));

        await waitFor(() => {
            expect(toastMock.error).toHaveBeenCalledWith(
                'smsReceive.priceIncreasedWithMin:{"points":"129.5"}',
            );
        });
        await waitFor(() => {
            expect(httpGetMock.mock.calls.filter(([url]) => url === "/api/sms/offers")).toHaveLength(2);
        });
        expect((await screen.findAllByText(/129\.5/)).length).toBeGreaterThan(0);
        fireEvent.click(screen.getByRole("button", { name: /smsReceive.getNumber/ }));
        await waitFor(() => {
            expect(httpPostMock).toHaveBeenLastCalledWith(
                "/api/sms/activations",
                expect.objectContaining({ provider: "herosms", service: "wa", country: 187, maxPrice: 1.85 }),
                { _silent: true },
            );
        });
    });

    it("supports HeroSMS duration selection, 2-min replace cooldown, free resend, and provider usage guide", async () => {
        httpGetMock.mockImplementation(async (url) => {
            if (url === "/api/sms/config") {
                return {
                    enabled: true,
                    pointsPerUsd: 70,
                    providers: [
                        { id: "herosms", enabled: true },
                        { id: "bee", enabled: true },
                    ],
                };
            }
            if (url === "/api/sms/offers") {
                return {
                    data: {
                        wa: {
                            187: {
                                prices: { default: 1.5, retail: 1.95, min: 1.95 },
                                counts: { total: 50, defaultPrice: 50 },
                                map: { "1.9500": 50, "2.6000": 60 },
                            },
                        },
                    },
                };
            }
            if (url === "/api/sms/activations") {
                return {
                    data: [
                        {
                            id: "hero-resend-1",
                            provider: "herosms",
                            service: "wa",
                            country: 187,
                            phone: "14155550199",
                            status: 6,
                            smsCode: "888999",
                            otpReceivedAt: new Date().toISOString(),
                            createdAt: new Date().toISOString(),
                            expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
                            costMilli: 136500,
                        },
                    ],
                };
            }
            return [];
        });
        httpPostMock.mockImplementation(async (url) => {
            if (url === "/api/sms/activations/hero-resend-1/resend") {
                return {
                    id: "hero-resend-1",
                    provider: "herosms",
                    service: "wa",
                    country: 187,
                    phone: "14155550199",
                    status: 3,
                    smsCode: "888999",
                    otpReceivedAt: new Date().toISOString(),
                    createdAt: new Date().toISOString(),
                    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
                    costMilli: 136500,
                };
            }
            if (url === "/api/sms/activations") {
                return {
                    data: [
                        {
                            id: "hero-dur-24",
                            provider: "herosms",
                            service: "wa",
                            country: 187,
                            phone: "14155550200",
                            status: 4,
                            durationHours: 24,
                            createdAt: new Date().toISOString(),
                            costMilli: 273000,
                        },
                    ],
                };
            }
            return {};
        });

        render(<SmsReceivePage />);

        // Provider-specific usage guide renders HeroSMS tips
        expect(await screen.findByText("smsReceive.usageGuide.heroWindow")).toBeInTheDocument();

        // Free resend button is visible for active HeroSMS order with received code within expiry
        fireEvent.click(await screen.findByRole("button", { name: "smsReceive.resend" }));
        await waitFor(() => {
            expect(httpPostMock).toHaveBeenCalledWith("/api/sms/activations/hero-resend-1/resend", {}, { _silent: true });
        });

        // Select WhatsApp -> US #187 -> 1 day (24h) duration -> buy sends duration: 24 & maxPrice: 3.9
        await chooseService(/WhatsApp/);
        fireEvent.click(await screen.findByRole("button", { name: /#187/ }));
        fireEvent.click(await screen.findByRole("button", { name: /smsReceive\.durationDays:\{"days":1\}/ }));
        fireEvent.click(screen.getByRole("button", { name: /smsReceive.getNumber/ }));

        await waitFor(() => {
            expect(httpPostMock).toHaveBeenCalledWith(
                "/api/sms/activations",
                expect.objectContaining({ provider: "herosms", service: "wa", country: 187, duration: 24, maxPrice: 3.9 }),
                { _silent: true },
            );
        });

        // Newly purchased HeroSMS order shows 2-minute replace cooldown disabled button
        expect(await screen.findByRole("button", { name: /smsReceive\.replaceIn/ })).toBeDisabled();
    });

    it("prefers retail/stable tier price over scarce min tier, matches exact markup points, and steps up on 404 NO_NUMBERS", async () => {
        httpGetMock.mockImplementation(async (url) => {
            if (url === "/api/sms/config") {
                return { enabled: true, pointsPerUsd: 70, markupPercent: 3 };
            }
            if (url === "/api/sms/offers") {
                return {
                    data: {
                        tg: {
                            137: {
                                prices: { default: 0.26, retail: 0.35, min: 0.26 },
                                counts: { total: 3109 },
                                map: { "0.2600": 2, "0.3500": 3107, "0.5000": 500 },
                            },
                        },
                    },
                };
            }
            return [];
        });
        httpPostMock
            .mockRejectedValueOnce({
                response: {
                    status: 404,
                    data: { code: 404, message: "暂无可用号码", data: null },
                },
            })
            .mockResolvedValueOnce({
                data: [{ id: "act-mw-1", service: "tg", country: 137, phone: "265999000111", status: 4, costMilli: 36050 }],
            });

        render(<SmsReceivePage />);
        await chooseService(/Telegram/);

        // 0.35 * 70 * 1.03 = 25.235 (exact, skips scarce 0.26 tier with only 2 numbers)
        expect(await screen.findByText('smsReceive.pointsAmount:{"points":"25.235"}')).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /#137/ }));
        fireEvent.click(screen.getByRole("button", { name: /smsReceive\.getNumber/ }));

        // 404 NO_NUMBERS steps up to next available price tier (0.50 -> 36.05 points) and refreshes offers
        await waitFor(() => {
            expect(toastMock.error).toHaveBeenCalledWith(
                'smsReceive.priceIncreasedWithMin:{"points":"36.05"}',
            );
        });
        await waitFor(() => {
            expect(httpGetMock.mock.calls.filter(([url]) => url === "/api/sms/offers")).toHaveLength(2);
        });
        expect((await screen.findAllByText(/36\.05/)).length).toBeGreaterThan(0);

        fireEvent.click(screen.getByRole("button", { name: /smsReceive\.getNumber/ }));
        await waitFor(() => {
            expect(httpPostMock).toHaveBeenLastCalledWith(
                "/api/sms/activations",
                expect.objectContaining({ provider: "herosms", service: "tg", country: 137, maxPrice: 0.5 }),
                { _silent: true },
            );
        });
    });
});

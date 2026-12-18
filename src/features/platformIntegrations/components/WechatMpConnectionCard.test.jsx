import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WechatMpConnectionCard from "./WechatMpConnectionCard";
import { wechatMpService } from "../services/publishingService";

vi.mock("react-i18next", () => ({
    useTranslation: () => ({
        t: (key) => key,
        i18n: { resolvedLanguage: "zh" },
    }),
}));

vi.mock("@shared/hooks/useToast", () => ({
    useToast: () => ({
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
    }),
}));

vi.mock("../services/publishingService", () => ({
    wechatMpService: {
        getConfig: vi.fn(),
        saveConfig: vi.fn(),
        testConnection: vi.fn(),
        getAuthorizationStatus: vi.fn(),
        disconnect: vi.fn(),
    },
}));

describe("WechatMpConnectionCard & WechatMpConfigModal", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        wechatMpService.getConfig.mockResolvedValue({
            configured: false,
            appId: "",
            secretConfigured: false,
            accountType: "personal",
            integrationMode: "publish_only",
            publishAction: "draft",
            egressIp: "101.33.246.103",
        });
        wechatMpService.getAuthorizationStatus.mockResolvedValue({
            status: "NOT_AUTHORIZED",
            profile: null,
        });
        wechatMpService.saveConfig.mockResolvedValue({
            configured: true,
            status: "AUTHORIZED",
            appId: "wx8fb8580b51eada51",
            accountNickname: "因可-Lyraora",
            accountType: "personal",
            integrationMode: "publish_and_reply",
        });
    });

    it("opens config modal, shows Aliyun static egress IP, and switches menu vs auto-reply mode", async () => {
        render(
            <WechatMpConnectionCard
                displayName="微信公众号"
                logoSrc="/assets/platform-logos/wechat.svg"
                initialStatus="NOT_AUTHORIZED"
            />,
        );

        fireEvent.click(
            screen.getByRole("button", {
                name: /profile\.platformConnections\.card\.connect/,
            }),
        );

        expect(await screen.findByText("101.33.246.103")).toBeInTheDocument();
        expect(
            screen.getByText("profile.wechatMp.personalCapabilityNote"),
        ).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText("profile.wechatMp.appIdLabel"), {
            target: { value: "wx8fb8580b51eada51" },
        });
        fireEvent.change(
            screen.getByLabelText("profile.wechatMp.appSecretLabel"),
            {
                target: { value: "abcdef0123456789abcdef0123456789" },
            },
        );

        // Switch to message auto-reply mode and verify mutex warning + callback token requirement.
        fireEvent.click(
            screen.getByRole("button", {
                name: /profile\.wechatMp\.modePublishAndReply/,
            }),
        );
        expect(
            screen.getByText("profile.wechatMp.menuMutexWarning"),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", {
                name: "profile.wechatMp.saveAndVerify",
            }),
        );
        expect(await screen.findByRole("alert")).toHaveTextContent(
            "profile.wechatMp.callbackTokenRequired",
        );

        fireEvent.change(
            screen.getByLabelText("profile.wechatMp.callbackTokenLabel"),
            {
                target: { value: "myCallbackToken123" },
            },
        );
        fireEvent.click(
            screen.getByRole("checkbox", {
                name: "profile.wechatMp.aiReplyLabel",
            }),
        );
        fireEvent.change(
            screen.getByLabelText("profile.wechatMp.aiReplyPromptLabel"),
            {
                target: { value: "前端与 AI 技术答疑助手" },
            },
        );
        fireEvent.click(
            screen.getByRole("button", {
                name: "profile.wechatMp.saveAndVerify",
            }),
        );

        await waitFor(() =>
            expect(wechatMpService.saveConfig).toHaveBeenCalledWith(
                expect.objectContaining({
                    appId: "wx8fb8580b51eada51",
                    appSecret: "abcdef0123456789abcdef0123456789",
                    accountType: "personal",
                    integrationMode: "publish_and_reply",
                    publishAction: "draft",
                    callbackToken: "myCallbackToken123",
                    aiReplyEnabled: true,
                    aiReplyPrompt: "前端与 AI 技术答疑助手",
                    verify: true,
                }),
            ),
        );
    });
});

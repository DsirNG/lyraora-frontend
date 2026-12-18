import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "@/locales/en";
import { adminMcpService } from "@features/agent";
import { adminService } from "../services/adminService";
import AdminPluginsPage from "./AdminPluginsPage";

const toast = { success: vi.fn(), error: vi.fn() };
vi.mock("@shared/hooks/useToast", () => ({ useToast: () => toast }));

const field = (key, type, extra = {}) => ({
    key,
    type,
    value: "",
    source: "unconfigured",
    configured: false,
    ...extra,
});
const settings = (over = {}) => ({
    enabled: true,
    encryptionReady: true,
    revision: 7,
    fields: [
        field("PLUGIN_OAUTH_PUBLIC_API_BASE", "url", {
            value: "https://api.dinqor.cn",
            source: "admin",
        }),
        field("PLUGIN_OAUTH_FRONTEND_URL", "url", {
            value: "https://www.lyraora.com",
            source: "admin",
        }),
        field("GITHUB_OAUTH_CLIENT_ID", "text", {
            value: "gh-id",
            source: "admin",
        }),
        field("GITHUB_OAUTH_CLIENT_SECRET", "secret", {
            configured: true,
            maskedValue: "gh****et",
            source: "admin",
        }),
        field("GOOGLE_OAUTH_CLIENT_ID", "text", {
            value: "goog-id",
            source: "admin",
        }),
        field("GOOGLE_OAUTH_CLIENT_SECRET", "secret"),
    ],
    ...over,
});

async function mount() {
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({
        lng: "en",
        resources: { en: { translation: en } },
        interpolation: { escapeValue: false },
    });
    return render(
        <I18nextProvider i18n={i18n}>
            <AdminPluginsPage />
        </I18nextProvider>,
    );
}
const t = en.adminPlugins;
const openPluginEdit = (key) => {
    const row = within(screen.getByTestId(`plugin-row-${key}`));
    fireEvent.click(row.getByRole("button", { name: t.edit }));
};
const github = () => within(screen.getByTestId("provider-github"));
const google = () => within(screen.getByTestId("provider-google"));

beforeEach(() => {
    toast.success.mockClear();
    toast.error.mockClear();
    vi.spyOn(adminMcpService, "list").mockResolvedValue([]);
});
afterEach(() => vi.restoreAllMocks());

it("renders all 7 public Lyraora plugins with configured / partial status", async () => {
    const get = vi
        .spyOn(adminService, "getServiceSettings")
        .mockResolvedValue(settings());
    await mount();
    expect(await screen.findByTestId("status-github")).toHaveTextContent(
        t.status.configured,
    );
    expect(screen.getByTestId("status-google")).toHaveTextContent(
        t.status.partial,
    );
    expect(screen.getByTestId("plugin-row-dinqor")).toBeInTheDocument();
    expect(screen.getByTestId("plugin-row-github")).toBeInTheDocument();
    expect(screen.getByTestId("plugin-row-gmail")).toBeInTheDocument();
    expect(screen.getByTestId("plugin-row-notion")).toBeInTheDocument();
    expect(screen.getByTestId("plugin-row-linear")).toBeInTheDocument();
    expect(screen.getByTestId("plugin-row-google_drive")).toBeInTheDocument();
    expect(
        screen.getByTestId("plugin-row-google_calendar"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("status-google_calendar")).toHaveTextContent(
        t.status.partial,
    );
    expect(
        within(screen.getByTestId("plugin-row-gmail")).getByText(
            /Missing:.*Client Secret/,
        ),
    ).toBeInTheDocument();
    expect(get.mock.calls[0][0]).toEqual({ owner: "agent", section: "runtime" });
});

it("shows unconfigured status when nothing is set", async () => {
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(
        settings({
            fields: settings().fields.map((f) => ({
                ...f,
                value: f.type === "secret" ? undefined : "",
                configured: false,
            })),
        }),
    );
    await mount();
    expect(await screen.findByTestId("status-github")).toHaveTextContent(
        t.status.unconfigured,
    );
    expect(screen.getByTestId("status-google")).toHaveTextContent(
        t.status.unconfigured,
    );
});

it("derives the callback URL live in the edit drawer and normalises trailing slashes", async () => {
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(settings());
    await mount();
    await screen.findByTestId("status-github");
    openPluginEdit("github");
    expect(
        github().getByText("https://api.dinqor.cn/api/auth/github/callback"),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(t.site.apiBase), {
        target: { value: "https://new.example.com//" },
    });
    expect(
        github().getByText("https://new.example.com/api/auth/github/callback"),
    ).toBeInTheDocument();
    openPluginEdit("gmail");
    expect(
        google().getByText("https://new.example.com/api/auth/google/callback"),
    ).toBeInTheDocument();
    expect(google().getByText("https://www.lyraora.com")).toBeInTheDocument();
});

it("derives the Notion callback URL on its dedicated OAuth path", async () => {
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(settings());
    await mount();
    await screen.findByTestId("status-github");
    openPluginEdit("notion");
    const drawer = within(screen.getByTestId("provider-notion"));
    expect(
        drawer.getByText("https://api.dinqor.cn/api/oauth/notion/callback"),
    ).toBeInTheDocument();
    // Notion registers only a redirect URI, so no homepage / JS-origin row is shown.
    expect(drawer.getAllByRole("button", { name: en.common.copy })).toHaveLength(
        1,
    );
});

it("saves the Notion client id and secret under their own keys", async () => {
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(settings());
    const save = vi
        .spyOn(adminService, "saveServiceSettings")
        .mockResolvedValue({});
    await mount();
    await screen.findByTestId("status-github");
    openPluginEdit("notion");
    const drawer = within(screen.getByTestId("provider-notion"));
    fireEvent.change(drawer.getByLabelText(t.clientId), {
        target: { value: "notion-id" },
    });
    fireEvent.change(drawer.getByLabelText(t.clientSecret), {
        target: { value: "notion-secret" },
    });
    fireEvent.click(
        screen.getAllByRole("button", { name: en.common.save }).at(-1),
    );
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][2].values).toEqual({
        NOTION_OAUTH_CLIENT_ID: "notion-id",
        NOTION_OAUTH_CLIENT_SECRET: "notion-secret",
    });
});

it("rejects origins with a path and blocks saving", async () => {
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(settings());
    await mount();
    await screen.findByTestId("status-github");
    fireEvent.change(screen.getByLabelText(t.site.apiBase), {
        target: { value: "https://x.com/api" },
    });
    expect(screen.getByText(t.invalidUrl)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.common.save })).toBeDisabled();
});

it("saves only changed fields, never a blank secret, and reloads", async () => {
    const get = vi
        .spyOn(adminService, "getServiceSettings")
        .mockResolvedValue(settings());
    const save = vi
        .spyOn(adminService, "saveServiceSettings")
        .mockResolvedValue({});
    await mount();
    await screen.findByTestId("status-github");
    openPluginEdit("gmail");
    fireEvent.change(google().getByLabelText(t.clientId), {
        target: { value: "goog-new" },
    });
    fireEvent.change(screen.getByLabelText(t.site.frontend), {
        target: { value: "https://www.lyraora.com/" },
    });
    const saveButtons = screen.getAllByRole("button", { name: en.common.save });
    fireEvent.click(saveButtons.at(-1));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0].slice(0, 3)).toEqual([
        "agent",
        "runtime",
        {
            revision: 7,
            values: { GOOGLE_OAUTH_CLIENT_ID: "goog-new" },
            reset: [],
        },
    ]);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(t.saved));
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(1));
});

it("sends a newly typed secret and never renders stored secrets in clear text", async () => {
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(settings());
    const save = vi
        .spyOn(adminService, "saveServiceSettings")
        .mockResolvedValue({});
    const reveal = vi.spyOn(adminService, "revealServiceSecret");
    const { container } = await mount();
    await screen.findByTestId("status-github");
    openPluginEdit("github");
    const ghSecret = github().getByLabelText(t.clientSecret);
    expect(ghSecret).toHaveAttribute("type", "password");
    expect(ghSecret).toHaveValue("");
    expect(ghSecret).toHaveAttribute("placeholder", t.secretKeep);
    expect(container.innerHTML).not.toContain("gh-secret-plain");
    expect(reveal).not.toHaveBeenCalled();

    openPluginEdit("gmail");
    fireEvent.change(google().getByLabelText(t.clientSecret), {
        target: { value: "s3cret" },
    });
    fireEvent.click(
        screen.getAllByRole("button", { name: en.common.save }).at(-1),
    );
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][2].values).toEqual({
        GOOGLE_OAUTH_CLIENT_SECRET: "s3cret",
    });
});

it("shows a toast error when saving fails and keeps the draft", async () => {
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(settings());
    vi.spyOn(adminService, "saveServiceSettings").mockRejectedValue({
        response: { status: 500, data: { message: "boom" } },
    });
    await mount();
    await screen.findByTestId("status-github");
    openPluginEdit("github");
    const id = github().getByLabelText(t.clientId);
    fireEvent.change(id, { target: { value: "changed" } });
    fireEvent.click(
        screen.getAllByRole("button", { name: en.common.save }).at(-1),
    );
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("boom"));
    expect(id).toHaveValue("changed");
    expect(toast.success).not.toHaveBeenCalled();
});

it("disables copy buttons when the base URL is empty", async () => {
    vi.spyOn(adminService, "getServiceSettings").mockResolvedValue(settings());
    await mount();
    await screen.findByTestId("status-github");
    openPluginEdit("github");
    const copies = github().getAllByRole("button", { name: en.common.copy });
    expect(copies[0]).toBeEnabled();
    fireEvent.change(screen.getByLabelText(t.site.apiBase), {
        target: { value: "" },
    });
    expect(
        github().getAllByRole("button", { name: en.common.copy })[0],
    ).toBeDisabled();
    expect(github().getByText(t.register.needBase)).toBeInTheDocument();
    expect(
        github().getAllByRole("button", { name: en.common.copy })[1],
    ).toBeEnabled();
});

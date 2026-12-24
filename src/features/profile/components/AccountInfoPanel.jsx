import Button from "@shared/ui/primitives/Button";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
    AtSign,
    CalendarDays,
    Camera,
    Check,
    CheckCircle2,
    KeyRound,
    Loader2,
    Pencil,
    Shield,
    UserRound,
    X,
} from "lucide-react";
import { upload as uploadFile } from "@api";
import {
    sendEmailCode,
    updateEmail,
    updateProfile,
    useAuthSession,
} from "@features/auth";
import { useToast } from "@shared/hooks/useToast";
import FormField from "@shared/ui/forms/FormField";
import { formInputCls } from "@shared/ui/forms/formStyles";

const USERNAME_PATTERN = /^[A-Za-z0-9_@.+-]{3,30}$/;
const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_CONTENT_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
]);

/**
 * 账户信息面板：空间化头像与昵称编辑卡 + 四宫格只读元数据条。
 */
const AccountInfoPanel = () => {
    const { t, i18n } = useTranslation();
    const toast = useToast();
    const { userInfo } = useAuthSession();
    const [nickname, setNickname] = useState(
        userInfo?.nickname || userInfo?.username || "",
    );
    const [avatar, setAvatar] = useState(userInfo?.avatar || "");
    const [saving, setSaving] = useState(false);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [avatarError, setAvatarError] = useState(false);
    const [editingUsername, setEditingUsername] = useState(false);
    const [usernameDraft, setUsernameDraft] = useState(userInfo?.username || "");
    const [savingUsername, setSavingUsername] = useState(false);
    const [editingEmail, setEditingEmail] = useState(false);
    const [emailDraft, setEmailDraft] = useState(userInfo?.email || "");
    const [emailCode, setEmailCode] = useState("");
    const [sendingEmailCode, setSendingEmailCode] = useState(false);
    const [emailCountdown, setEmailCountdown] = useState(0);
    const [savingEmail, setSavingEmail] = useState(false);
    const avatarInputRef = useRef(null);

    useEffect(() => {
        if (emailCountdown <= 0) return undefined;
        const timer = setTimeout(
            () => setEmailCountdown((seconds) => Math.max(0, seconds - 1)),
            1000,
        );
        return () => clearTimeout(timer);
    }, [emailCountdown]);

    const dateFormatter = useMemo(
        () =>
            new Intl.DateTimeFormat(i18n.language, {
                dateStyle: "medium",
            }),
        [i18n.language],
    );

    const displayName = userInfo?.nickname || userInfo?.username || "";
    const avatarText = (displayName || "XL").slice(0, 2).toUpperCase();

    const handleAvatarError = useCallback(() => setAvatarError(true), []);
    const handleAvatarLoad = useCallback(() => setAvatarError(false), []);

    const avatarPreview =
        avatar.trim() && !avatarError ? (
            <img
                src={avatar.trim()}
                alt={t("profile.account.avatar")}
                onError={handleAvatarError}
                onLoad={handleAvatarLoad}
                className="h-full w-full rounded-full object-cover"
            />
        ) : null;

    const handleAvatarFileChange = async (event) => {
        const input = event.currentTarget;
        const file = input.files?.[0];
        input.value = "";
        if (!file) return;
        if (
            !AVATAR_CONTENT_TYPES.has(file.type) ||
            file.size > MAX_AVATAR_BYTES
        ) {
            toast.error(t("profile.account.avatarInvalid"));
            return;
        }

        setAvatarUploading(true);
        try {
            const uploaded = await uploadFile("/api/upload/oss", file, {
                fieldName: "file",
                extraData: { type: "avatar" },
                config: { _silent: true },
            });
            if (typeof uploaded?.url !== "string" || !uploaded.url.trim())
                throw new Error("Avatar upload response did not include a URL");

            const avatarUrl = new URL(
                uploaded.url,
                window.location.origin,
            ).toString();
            setAvatar(avatarUrl);
            setAvatarError(false);
            toast.info(t("profile.account.avatarUploadReady"));
        } catch {
            toast.error(t("profile.account.avatarUploadFailed"));
        } finally {
            setAvatarUploading(false);
        }
    };

    const handleSave = async () => {
        const trimmedNickname = nickname.trim();
        if (!trimmedNickname) {
            toast.error(t("profile.account.nicknameRequired"));
            return;
        }
        setSaving(true);
        try {
            const updated = await updateProfile({
                nickname: trimmedNickname,
                avatar: avatar.trim(),
            });
            window.dispatchEvent(
                new CustomEvent("auth:user-updated", {
                    detail: { user: updated },
                }),
            );
            toast.success(t("profile.account.saved"));
        } catch {
            // Shared HTTP handling presents the server error.
        } finally {
            setSaving(false);
        }
    };

    const openUsernameEditor = () => {
        setUsernameDraft(userInfo?.username || "");
        setEditingUsername(true);
    };

    const handleSaveUsername = async () => {
        const trimmedUsername = usernameDraft.trim();
        if (!USERNAME_PATTERN.test(trimmedUsername)) {
            toast.error(t("profile.account.usernameInvalid"));
            return;
        }
        if (trimmedUsername === userInfo?.username) {
            setEditingUsername(false);
            return;
        }
        setSavingUsername(true);
        try {
            const updated = await updateProfile({
                username: trimmedUsername,
                nickname: (
                    userInfo?.nickname ||
                    nickname.trim() ||
                    trimmedUsername
                ).trim(),
                avatar: (userInfo?.avatar ?? avatar.trim() ?? "").trim(),
            });
            window.dispatchEvent(
                new CustomEvent("auth:user-updated", {
                    detail: { user: updated },
                }),
            );
            setEditingUsername(false);
            toast.success(t("profile.account.usernameSaved"));
        } catch {
            // Shared HTTP handling presents the server error (e.g. username already taken).
        } finally {
            setSavingUsername(false);
        }
    };

    const openEmailEditor = () => {
        setEmailDraft(userInfo?.email || "");
        setEmailCode("");
        setEditingEmail(true);
    };

    const handleSendEmailCode = async () => {
        const trimmedEmail = emailDraft.trim().toLowerCase();
        if (!EMAIL_PATTERN.test(trimmedEmail)) {
            toast.error(t("profile.account.emailInvalid"));
            return;
        }
        if (sendingEmailCode || emailCountdown > 0) return;
        setSendingEmailCode(true);
        try {
            await sendEmailCode(trimmedEmail, "bind");
            setEmailCountdown(60);
            toast.success(t("profile.account.emailCodeSent"));
        } catch {
            // Shared HTTP handling presents the server error.
        } finally {
            setSendingEmailCode(false);
        }
    };

    const handleSaveEmail = async () => {
        const trimmedEmail = emailDraft.trim().toLowerCase();
        const trimmedCode = emailCode.trim();
        if (!EMAIL_PATTERN.test(trimmedEmail)) {
            toast.error(t("profile.account.emailInvalid"));
            return;
        }
        if (!/^\d{6}$/.test(trimmedCode)) {
            toast.error(t("profile.account.emailCodeInvalid"));
            return;
        }
        setSavingEmail(true);
        try {
            const updated = await updateEmail({
                email: trimmedEmail,
                code: trimmedCode,
            });
            window.dispatchEvent(
                new CustomEvent("auth:user-updated", {
                    detail: { user: updated },
                }),
            );
            setEditingEmail(false);
            setEmailCode("");
            toast.success(t("profile.account.emailSaved"));
        } catch {
            // Shared HTTP handling presents the server error.
        } finally {
            setSavingEmail(false);
        }
    };

    const loginMethodBadges = [
        userInfo?.phoneBound
            ? {
                  key: "phone",
                  label: userInfo?.phoneMasked
                      ? `${t("profile.account.methodPhone")} · ${userInfo.phoneMasked}`
                      : t("profile.account.methodPhone"),
              }
            : null,
        userInfo?.wechatBound
            ? {
                  key: "wechat",
                  label: t("profile.account.methodWechat"),
              }
            : null,
        userInfo?.email
            ? {
                  key: "email",
                  label: t("profile.account.methodEmail"),
              }
            : null,
    ].filter(Boolean);

    const readonlyFields = [
        {
            key: "username",
            label: t("profile.account.username"),
            value: userInfo?.username || "—",
            icon: UserRound,
        },
        {
            key: "email",
            label: t("profile.account.email"),
            value: userInfo?.email || t("profile.account.unbound"),
            isMutedValue: !userInfo?.email,
            icon: AtSign,
        },
        {
            key: "role",
            label: t("profile.account.role"),
            value: userInfo?.role || "—",
            icon: Shield,
        },
        {
            key: "createdAt",
            label: t("profile.account.memberSince"),
            value: userInfo?.createdAt
                ? dateFormatter.format(new Date(userInfo.createdAt))
                : "—",
            icon: CalendarDays,
        },
    ];

    return (
        <section className="space-y-6">
            <div>
                <div className="text-title font-semibold tracking-tight text-ink">
                    {t("profile.account.title")}
                </div>
                <div className="mt-1 text-caption leading-5 text-ink-muted">
                    {t("profile.account.description")}
                </div>
            </div>

            {/* Interactive Profile Identity Editor */}
            <div className="flex flex-col gap-5 rounded-card border border-border-subtle bg-surface/50 p-5 sm:flex-row sm:items-center sm:gap-6">
                <div className="flex shrink-0 flex-col items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={avatarUploading || saving}
                        className="group relative h-20 w-20 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-wait"
                        title={t("profile.account.uploadAvatar")}
                        aria-label={t("profile.account.uploadAvatar")}
                    >
                        <span className="relative block h-full w-full overflow-hidden rounded-full bg-surface-muted text-title font-semibold uppercase text-ink ring-1 ring-border transition-all duration-200 group-hover:ring-border-strong">
                            {avatarPreview ? (
                                <span className="block h-full w-full transition-transform duration-200 group-hover:scale-[1.03]">
                                    {avatarPreview}
                                </span>
                            ) : (
                                <span className="grid h-full w-full place-items-center transition-colors duration-200 group-hover:bg-surface-hover">
                                    {avatarText}
                                </span>
                            )}
                            {avatarUploading ? (
                                <span className="absolute inset-0 grid place-items-center bg-canvas/70 text-ink backdrop-blur-[2px]">
                                    <Loader2
                                        className="h-5 w-5 animate-spin"
                                        aria-hidden="true"
                                    />
                                </span>
                            ) : null}
                        </span>
                        <span
                            aria-hidden="true"
                            className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full border-2 border-surface-elevated bg-surface-elevated text-ink-secondary shadow-subtle ring-1 ring-border/70 transition-all duration-150 group-hover:scale-105 group-hover:bg-ink group-hover:text-canvas group-hover:ring-ink"
                        >
                            <Camera className="h-3.5 w-3.5" />
                        </span>
                    </button>
                    <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/gif,image/webp"
                        onChange={handleAvatarFileChange}
                        disabled={avatarUploading || saving}
                        className="sr-only"
                        tabIndex={-1}
                        aria-hidden="true"
                    />
                    <div
                        className={`max-w-40 text-center text-micro ${
                            avatarError ? "text-danger" : "text-ink-faint"
                        }`}
                    >
                        {avatarError
                            ? t("profile.account.avatarInvalid")
                            : t("profile.account.avatarHint")}
                    </div>
                </div>

                <div className="min-w-0 flex-1 space-y-3.5">
                    <FormField
                        label={t("profile.account.nickname")}
                        htmlFor="account-nickname"
                    >
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                            <div className="relative min-w-0 flex-1">
                                <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
                                <input
                                    id="account-nickname"
                                    type="text"
                                    maxLength={30}
                                    value={nickname}
                                    onChange={(event) =>
                                        setNickname(event.target.value)
                                    }
                                    placeholder={t(
                                        "profile.account.nicknamePlaceholder",
                                    )}
                                    className={`${formInputCls} rounded-full pl-10`}
                                />
                            </div>
                            <Button
                                onClick={handleSave}
                                variant="ink"
                                icon={CheckCircle2}
                                loading={saving}
                                disabled={avatarUploading}
                                className="shrink-0 rounded-full px-5"
                            >
                                {t("profile.account.save")}
                            </Button>
                        </div>
                    </FormField>
                </div>
            </div>

            {/* 2x2 Hairline Account Metadata Grid + Login Methods */}
            <div className="overflow-hidden rounded-card border border-border-subtle bg-surface/40">
                <div className="grid divide-y divide-border-subtle sm:grid-cols-2 sm:divide-y-0">
                    {readonlyFields.map((field, index) => {
                        const Icon = field.icon;
                        const isUsernameField = field.key === "username";
                        const isEmailField = field.key === "email";
                        return (
                            <div
                                key={field.key}
                                className={`flex items-center gap-3.5 border-border-subtle px-4 py-3.5 transition-colors hover:bg-surface/80 ${
                                    index >= 2 ? "sm:border-t" : ""
                                } ${index % 2 === 1 ? "sm:border-l" : ""}`}
                            >
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-muted text-ink-muted">
                                    <Icon className="h-3.5 w-3.5" />
                                </span>
                                <div className="min-w-0 flex-1">
                                    <div className="text-micro font-medium text-ink-faint">
                                        {field.label}
                                    </div>
                                    {isUsernameField && editingUsername ? (
                                        <div className="mt-1 flex items-center gap-1.5">
                                            <input
                                                type="text"
                                                maxLength={30}
                                                value={usernameDraft}
                                                onChange={(event) =>
                                                    setUsernameDraft(
                                                        event.target.value,
                                                    )
                                                }
                                                onKeyDown={(event) => {
                                                    if (event.key === "Enter") {
                                                        void handleSaveUsername();
                                                    } else if (
                                                        event.key === "Escape"
                                                    ) {
                                                        setEditingUsername(
                                                            false,
                                                        );
                                                    }
                                                }}
                                                disabled={savingUsername}
                                                placeholder={t(
                                                    "profile.account.usernamePlaceholder",
                                                )}
                                                className={`${formInputCls} h-7 min-w-0 flex-1 rounded-lg px-2.5 text-caption`}
                                                autoFocus
                                            />
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    void handleSaveUsername()
                                                }
                                                disabled={savingUsername}
                                                aria-label={t(
                                                    "profile.account.save",
                                                )}
                                                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ink text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
                                            >
                                                {savingUsername ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                    <Check className="h-3.5 w-3.5" />
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setEditingUsername(false)
                                                }
                                                disabled={savingUsername}
                                                aria-label={t("common.cancel")}
                                                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-border-subtle bg-surface text-ink-muted transition-colors hover:bg-surface-hover hover:text-ink"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-1.5">
                                            <div
                                                className={`truncate text-caption font-semibold ${
                                                    field.isMutedValue
                                                        ? "text-ink-faint"
                                                        : "text-ink"
                                                }`}
                                                title={field.value}
                                            >
                                                {field.value}
                                            </div>
                                            {isUsernameField ? (
                                                <button
                                                    type="button"
                                                    onClick={openUsernameEditor}
                                                    title={t(
                                                        "profile.account.editUsername",
                                                    )}
                                                    aria-label={t(
                                                        "profile.account.editUsername",
                                                    )}
                                                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-ink-faint transition-colors hover:bg-surface-muted hover:text-ink"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </button>
                                            ) : null}
                                            {isEmailField ? (
                                                <button
                                                    type="button"
                                                    onClick={openEmailEditor}
                                                    title={t(
                                                        "profile.account.editEmail",
                                                    )}
                                                    aria-label={t(
                                                        "profile.account.editEmail",
                                                    )}
                                                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-ink-faint transition-colors hover:bg-surface-muted hover:text-ink"
                                                >
                                                    <Pencil className="h-3.5 w-3.5" />
                                                </button>
                                            ) : null}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Bound Login Methods Strip */}
                <div className="flex flex-wrap items-center gap-3.5 border-t border-border-subtle px-4 py-3.5">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-muted text-ink-muted">
                        <KeyRound className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="text-micro font-medium text-ink-faint">
                            {t("profile.account.loginMethods")}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                            {loginMethodBadges.length > 0 ? (
                                loginMethodBadges.map((item) => (
                                    <span
                                        key={item.key}
                                        className="inline-flex items-center rounded-full bg-surface-muted px-2.5 py-0.5 text-micro font-medium text-ink-secondary"
                                    >
                                        {item.label}
                                    </span>
                                ))
                            ) : (
                                <span className="text-caption text-ink-faint">
                                    —
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Email Bind / Change Modal (only closable via the X button) */}
            {editingEmail && typeof document !== "undefined"
                ? createPortal(
                      <div
                          className="fixed inset-0 z-[70] flex items-center justify-center bg-canvas/70 p-4 backdrop-blur-sm"
                          role="dialog"
                          aria-modal="true"
                          aria-labelledby="account-email-modal-title"
                      >
                          <div className="w-full max-w-md space-y-5 rounded-modal border border-border bg-surface-elevated p-5 shadow-float">
                              <div className="flex items-start justify-between gap-3">
                                  <div>
                                      <h3
                                          id="account-email-modal-title"
                                          className="text-title font-semibold text-ink"
                                      >
                                          {userInfo?.email
                                              ? t("profile.account.changeEmailTitle")
                                              : t("profile.account.bindEmailTitle")}
                                      </h3>
                                      <p className="mt-1 text-caption text-ink-muted">
                                          {t("profile.account.emailEditHint")}
                                      </p>
                                  </div>
                                  <button
                                      type="button"
                                      onClick={() => setEditingEmail(false)}
                                      disabled={savingEmail}
                                      aria-label={t("common.close")}
                                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink disabled:opacity-50"
                                  >
                                      <X className="h-4 w-4" />
                                  </button>
                              </div>
                              <div className="space-y-4">
                                  <FormField
                                      label={t("profile.account.email")}
                                      htmlFor="account-email-input"
                                  >
                                      <input
                                          id="account-email-input"
                                          type="email"
                                          value={emailDraft}
                                          onChange={(event) =>
                                              setEmailDraft(event.target.value)
                                          }
                                          placeholder={t(
                                              "profile.account.emailPlaceholder",
                                          )}
                                          disabled={savingEmail}
                                          className={`${formInputCls} rounded-xl`}
                                          autoFocus
                                      />
                                  </FormField>
                                  <FormField
                                      label={t("profile.account.emailCodeLabel")}
                                      htmlFor="account-email-code"
                                  >
                                      <div className="flex items-center gap-2">
                                          <input
                                              id="account-email-code"
                                              type="text"
                                              inputMode="numeric"
                                              maxLength={6}
                                              value={emailCode}
                                              onChange={(event) =>
                                                  setEmailCode(
                                                      event.target.value.replace(
                                                          /\D/g,
                                                          "",
                                                      ),
                                                  )
                                              }
                                              placeholder={t(
                                                  "profile.account.emailCodePlaceholder",
                                              )}
                                              disabled={savingEmail}
                                              className={`${formInputCls} min-w-0 flex-1 rounded-xl`}
                                          />
                                          <Button
                                              type="button"
                                              variant="outline"
                                              size="sm"
                                              loading={sendingEmailCode}
                                              disabled={
                                                  emailCountdown > 0 ||
                                                  savingEmail
                                              }
                                              onClick={() =>
                                                  void handleSendEmailCode()
                                              }
                                              className="shrink-0 rounded-xl"
                                          >
                                              {emailCountdown > 0
                                                  ? t(
                                                        "profile.account.resendCode",
                                                        {
                                                            seconds:
                                                                emailCountdown,
                                                        },
                                                    )
                                                  : t(
                                                        "profile.account.sendCode",
                                                    )}
                                          </Button>
                                      </div>
                                  </FormField>
                              </div>
                              <div className="flex justify-end">
                                  <Button
                                      type="button"
                                      variant="ink"
                                      size="sm"
                                      loading={savingEmail}
                                      onClick={() => void handleSaveEmail()}
                                      className="rounded-full px-5"
                                  >
                                      {t("profile.account.saveEmail")}
                                  </Button>
                              </div>
                          </div>
                      </div>,
                      document.body,
                  )
                : null}
        </section>
    );
};

export default AccountInfoPanel;

import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

const PRIVACY_SECTIONS = [
    {
        id: "scope",
        titleKey: "legal.privacy.sections.scope.title",
        bodyKey: "legal.privacy.sections.scope.body",
    },
    {
        id: "phoneAuth",
        titleKey: "legal.privacy.sections.phoneAuth.title",
        bodyKey: "legal.privacy.sections.phoneAuth.body",
    },
    {
        id: "thirdParty",
        titleKey: "legal.privacy.sections.thirdParty.title",
        bodyKey: "legal.privacy.sections.thirdParty.body",
    },
    {
        id: "googleData",
        titleKey: "legal.privacy.sections.googleData.title",
        bodyKey: "legal.privacy.sections.googleData.body",
    },
    {
        id: "googleLimitedUse",
        titleKey: "legal.privacy.sections.googleLimitedUse.title",
        bodyKey: "legal.privacy.sections.googleLimitedUse.body",
    },
    {
        id: "storageSecurity",
        titleKey: "legal.privacy.sections.storageSecurity.title",
        bodyKey: "legal.privacy.sections.storageSecurity.body",
    },
    {
        id: "userRights",
        titleKey: "legal.privacy.sections.userRights.title",
        bodyKey: "legal.privacy.sections.userRights.body",
    },
    {
        id: "updates",
        titleKey: "legal.privacy.sections.updates.title",
        bodyKey: "legal.privacy.sections.updates.body",
    },
];

const TERMS_SECTIONS = [
    {
        id: "acceptance",
        titleKey: "legal.terms.sections.acceptance.title",
        bodyKey: "legal.terms.sections.acceptance.body",
    },
    {
        id: "accountPhone",
        titleKey: "legal.terms.sections.accountPhone.title",
        bodyKey: "legal.terms.sections.accountPhone.body",
    },
    {
        id: "acceptableUse",
        titleKey: "legal.terms.sections.acceptableUse.title",
        bodyKey: "legal.terms.sections.acceptableUse.body",
    },
    {
        id: "serviceAvailability",
        titleKey: "legal.terms.sections.serviceAvailability.title",
        bodyKey: "legal.terms.sections.serviceAvailability.body",
    },
    {
        id: "intellectualProperty",
        titleKey: "legal.terms.sections.intellectualProperty.title",
        bodyKey: "legal.terms.sections.intellectualProperty.body",
    },
    {
        id: "termination",
        titleKey: "legal.terms.sections.termination.title",
        bodyKey: "legal.terms.sections.termination.body",
    },
];

/** Public privacy policy and terms of service page for Lyraora web and SMS login compliance. */
export default function LegalDocumentPage({ kind = "privacy" }) {
    const { t } = useTranslation();
    const isPrivacy = kind !== "terms";
    const title = isPrivacy ? t("legal.privacy.title") : t("legal.terms.title");
    const subtitle = isPrivacy
        ? t("legal.privacy.subtitle")
        : t("legal.terms.subtitle");
    const intro = isPrivacy ? t("legal.privacy.intro") : t("legal.terms.intro");
    const sections = isPrivacy ? PRIVACY_SECTIONS : TERMS_SECTIONS;

    return (
        <main className="min-h-screen bg-canvas text-ink">
            <Helmet>
                <title>{`${title} - ${t("legal.brand")}`}</title>
            </Helmet>
            <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
                <header className="border-b border-border pb-6">
                    <div className="text-caption font-medium text-ink-muted">
                        {t("legal.brand")}
                    </div>
                    <h1 className="mt-1 text-display font-semibold tracking-tight text-ink">
                        {title}
                    </h1>
                    <div className="mt-2 text-body text-ink-secondary">
                        {subtitle}
                    </div>
                    <div className="mt-2 text-caption text-ink-muted">
                        {t("legal.effectiveDate")}
                    </div>
                </header>

                <article className="mt-8 space-y-6 rounded-card border border-border bg-surface p-6 sm:p-8">
                    <p className="text-body leading-relaxed text-ink-secondary">
                        {intro}
                    </p>
                    {sections.map((section, index) => (
                        <section key={section.id} className="space-y-2">
                            <h2 className="text-base font-semibold text-ink sm:text-lg">
                                {`${index + 1}. ${t(section.titleKey)}`}
                            </h2>
                            <p className="text-body leading-relaxed text-ink-secondary">
                                {t(section.bodyKey)}
                            </p>
                        </section>
                    ))}
                </article>

                <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 text-caption text-ink-muted">
                    <span>{t("legal.brand")}</span>
                    <div className="flex items-center gap-4">
                        <Link
                            to="/login"
                            className="underline underline-offset-4 hover:text-ink"
                        >
                            {t("legal.backToLogin")}
                        </Link>
                        <Link
                            to="/app"
                            className="underline underline-offset-4 hover:text-ink"
                        >
                            {t("legal.backToHome")}
                        </Link>
                    </div>
                </footer>
            </div>
        </main>
    );
}

import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import SEOHead, { SITE_URL } from "@shared/seo/SEOHead";

const PUBLIC_PAGES = {
    "/": {
        titleKey: "seo.home.title",
        descriptionKey: "seo.home.description",
    },
    "/legal/privacy/": {
        titleKey: "legal.privacy.title",
        descriptionKey: "legal.privacy.subtitle",
    },
    "/legal/terms/": {
        titleKey: "legal.terms.title",
        descriptionKey: "legal.terms.subtitle",
    },
};

const PRIVATE_PATHS = [
    "/login",
    "/app",
    "/admin",
    "/workspace",
    "/payment",
    "/404",
];

function normalisePathname(pathname) {
    if (pathname === "/") return pathname;
    return `${pathname.replace(/\/+$/, "")}/`;
}

export default function RouteSEO() {
    const { pathname } = useLocation();
    const { t } = useTranslation();
    const canonical = normalisePathname(pathname);
    const page = PUBLIC_PAGES[canonical];
    const isPrivate = PRIVATE_PATHS.some(
        (path) => canonical === `${path}/` || canonical.startsWith(`${path}/`),
    );

    if (page) {
        return (
            <SEOHead
                title={t(page.titleKey)}
                description={t(page.descriptionKey)}
                canonical={canonical}
            />
        );
    }

    if (isPrivate) {
        return <SEOHead canonical={canonical} noindex />;
    }

    return <SEOHead canonical={canonical} noindex />;
}

export { PUBLIC_PAGES, SITE_URL };

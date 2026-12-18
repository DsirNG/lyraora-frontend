import { Blocks } from "lucide-react";
import { PLUGIN_ICONS } from "./pluginCatalogModel";

const BrandSvg = ({ className = "h-4 w-4", children }) => (
    <svg
        viewBox="0 0 24 24"
        fill="none"
        className={className}
        aria-hidden="true"
    >
        {children}
    </svg>
);

const BRAND_ICONS = {
    github: ({ className }) => (
        <BrandSvg className={className}>
            <path
                fill="currentColor"
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
            />
        </BrandSvg>
    ),
    gmail: ({ className }) => (
        <BrandSvg className={className}>
            <path
                fill="#4285F4"
                d="M3.5 19h3v-7.3L2 8.4V17.5C2 18.3 2.7 19 3.5 19z"
            />
            <path
                fill="#34A853"
                d="M17.5 19h3c.8 0 1.5-.7 1.5-1.5V8.4l-4.5 3.3V19z"
            />
            <path
                fill="#FBBC04"
                d="M17.5 5.5v6.2L22 8.4V6.8c0-1.9-2.1-2.9-3.6-1.8l-.9.5z"
            />
            <path
                fill="#EA4335"
                d="M6.5 11.7V5.5l5.5 4.1 5.5-4.1v6.2L12 15.8l-5.5-4.1z"
            />
            <path
                fill="#C5221F"
                d="M2 6.8v1.6l4.5 3.3V5.5l-.9-.5C4.1 3.9 2 4.9 2 6.8z"
            />
        </BrandSvg>
    ),
    google_drive: ({ className }) => (
        <BrandSvg className={className}>
            <path fill="#0066DA" d="M5.4 20l3.3-5.7H22l-3.3 5.7H5.4z" />
            <path fill="#00AC47" d="M2 14.3L8.7 3l3.3 5.7L5.4 20 2 14.3z" />
            <path fill="#EA4335" d="M18.7 20l3.3-5.7-3.3-5.7-3.3 5.7 3.3 5.7z" />
            <path fill="#FFBA00" d="M15.4 14.3H22L15.3 3H8.7l6.7 11.3z" />
        </BrandSvg>
    ),
    google_calendar: ({ className }) => (
        <BrandSvg className={className}>
            <rect x="3" y="4" width="18" height="17" rx="3" fill="#4285F4" />
            <rect x="6" y="8" width="12" height="10" rx="1" fill="#FFFFFF" />
            <path fill="#EA4335" d="M18 15l3 3v-3h-3z" />
            <path fill="#34A853" d="M6 18h12v3H6z" />
            <path fill="#FBBC04" d="M18 8h3v7h-3z" />
            <text
                x="12"
                y="15.5"
                textAnchor="middle"
                fontSize="8"
                fontWeight="700"
                fill="#1A73E8"
                fontFamily="system-ui, sans-serif"
            >
                31
            </text>
        </BrandSvg>
    ),
    notion: ({ className }) => (
        <BrandSvg className={className}>
            <rect
                x="3.5"
                y="3.5"
                width="17"
                height="17"
                rx="3"
                stroke="currentColor"
                strokeWidth="1.8"
            />
            <path
                fill="currentColor"
                d="M8.4 16.5V7.5h1.9l4 5.7V7.5h1.6v9h-1.8l-4.1-5.8v5.8H8.4z"
            />
        </BrandSvg>
    ),
    linear: ({ className }) => (
        <BrandSvg className={className}>
            <circle cx="12" cy="12" r="9" fill="#5E6AD2" />
            <path
                stroke="#FFFFFF"
                strokeWidth="1.7"
                strokeLinecap="round"
                d="M6.5 14.2l3.3 3.3M5.8 11.2l7 7M7.8 8.2l8 8"
            />
        </BrandSvg>
    ),
    dinqor: ({ className }) => (
        <img
            src="/lyraora-logo.svg?v=lyraora2"
            alt=""
            aria-hidden="true"
            className={`${className || "h-4 w-4"} rounded-[5px] object-contain`}
        />
    ),
};

const PluginIcon = ({ pluginKey, className }) => {
    const BrandIcon = BRAND_ICONS[pluginKey];
    if (BrandIcon) return <BrandIcon className={className} />;
    const Icon = PLUGIN_ICONS[pluginKey] || Blocks;
    return <Icon className={className} aria-hidden="true" />;
};

export default PluginIcon;

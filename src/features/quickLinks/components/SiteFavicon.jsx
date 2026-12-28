import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { Globe } from "lucide-react";
import { getSiteHostname, parseSafeHttpUrl } from "../utils/url";

const SiteFavicon = ({ url, iconUrl = null, title = "", size = "md" }) => {
    const candidates = useMemo(() => {
        const list = [];
        const customParsed = parseSafeHttpUrl(iconUrl);
        if (customParsed && customParsed.protocol === "https:") {
            list.push(customParsed.toString());
        }
        const siteParsed = parseSafeHttpUrl(url);
        if (siteParsed) {
            list.push(`${siteParsed.origin}/favicon.ico`);
        }
        return [...new Set(list)];
    }, [iconUrl, url]);

    const [candidateIndex, setCandidateIndex] = useState(0);
    useEffect(() => {
        setCandidateIndex(0);
    }, [candidates]);

    const activeSrc = candidates[candidateIndex] || null;
    const sizeCls = size === "sm" ? "h-6 w-6 rounded-md" : "h-8 w-8 rounded-lg";
    const imgCls = size === "sm" ? "h-4 w-4" : "h-5 w-5";
    const fallbackChar = String(title || getSiteHostname(url) || "")
        .trim()
        .slice(0, 1)
        .toUpperCase();

    return (
        <span
            className={`grid shrink-0 place-items-center overflow-hidden border border-border-subtle bg-surface-muted text-ink-muted ${sizeCls}`}
            aria-hidden="true"
        >
            {activeSrc ? (
                <img
                    src={activeSrc}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setCandidateIndex((idx) => idx + 1)}
                    className={`${imgCls} object-contain`}
                />
            ) : fallbackChar ? (
                <span className="text-micro font-semibold leading-none text-ink-secondary">
                    {fallbackChar}
                </span>
            ) : (
                <Globe className={imgCls} />
            )}
        </span>
    );
};

SiteFavicon.propTypes = {
    url: PropTypes.string.isRequired,
    iconUrl: PropTypes.string,
    title: PropTypes.string,
    size: PropTypes.oneOf(["sm", "md"]),
};

export default SiteFavicon;

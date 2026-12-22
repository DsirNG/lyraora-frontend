import { useState } from "react";
import PropTypes from "prop-types";

const DEFAULT_COVER_SRC = "/default-cover.svg";

/**
 * Displays a real article/plan cover image when available, or falls back to the
 * unified static 16:9 Lyraora default cover image (/default-cover.svg).
 * Shows a subtle animated shimmer skeleton while the image is loading.
 */
const EditorialCover = ({
    coverImage,
    title,
    variant = "card",
    badge,
    priority = false,
    className = "",
}) => {
    const [failedSrc, setFailedSrc] = useState(null);
    const [loadedSrc, setLoadedSrc] = useState(null);
    const showImage = Boolean(coverImage) && failedSrc !== coverImage;
    const src = showImage ? coverImage : DEFAULT_COVER_SRC;
    const isLoaded = !showImage || loadedSrc === src;
    const loadingAttr = priority || variant === "thumb" ? "eager" : "lazy";

    if (variant === "thumb") {
        return (
            <div
                className={`relative h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-border-subtle bg-surface-muted ${className}`}
            >
                {!isLoaded ? (
                    <div
                        aria-hidden="true"
                        className="absolute inset-0 animate-pulse bg-gradient-to-r from-surface-muted via-surface-elevated to-surface-muted"
                    />
                ) : null}
                <img
                    src={src}
                    alt={title || "Lyraora"}
                    loading={loadingAttr}
                    decoding="async"
                    onLoad={() => setLoadedSrc(src)}
                    onError={() => {
                        if (showImage) setFailedSrc(coverImage);
                    }}
                    className={`h-full w-full object-cover transition-opacity duration-200 ${
                        isLoaded ? "opacity-100" : "opacity-0"
                    }`}
                />
            </div>
        );
    }

    return (
        <div
            className={`relative aspect-[16/9] w-full overflow-hidden bg-surface-muted ${className}`}
        >
            {!isLoaded ? (
                <div
                    aria-hidden="true"
                    className="absolute inset-0 animate-pulse bg-gradient-to-r from-surface-muted via-surface-elevated to-surface-muted"
                />
            ) : null}
            <img
                src={src}
                alt={title || "Lyraora"}
                loading={loadingAttr}
                decoding="async"
                onLoad={() => setLoadedSrc(src)}
                onError={() => {
                    if (showImage) setFailedSrc(coverImage);
                }}
                className={`h-full w-full object-cover transition-all duration-300 ease-out group-hover:scale-[1.03] ${
                    isLoaded ? "opacity-100" : "opacity-0"
                }`}
            />

            {badge ? (
                <span className="absolute right-2.5 top-2.5 inline-flex max-w-[65%] truncate rounded-full border border-white/20 bg-black/55 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                    {badge}
                </span>
            ) : null}
        </div>
    );
};

EditorialCover.propTypes = {
    coverImage: PropTypes.string,
    title: PropTypes.string,
    seed: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    variant: PropTypes.oneOf(["card", "thumb"]),
    badge: PropTypes.string,
    priority: PropTypes.bool,
    className: PropTypes.string,
};

export default EditorialCover;

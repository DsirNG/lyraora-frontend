import React, { useState, useRef, useEffect, useCallback, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import styles from "./index.module.css";

const EMPTY_OPTIONS = [];

const DownIcon = () => (
    <svg width="1rem" height="1rem" viewBox="0 0 16 16" fill="none">
        <path
            d="M4 6L8 10L12 6"
            stroke="currentColor"
            strokeWidth="1.66667"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    </svg>
);

const CustomSelect = ({
    id,
    options = EMPTY_OPTIONS,
    value,
    onChange,
    placeholder = "请选择",
    className = "",
    size = "md",
    variant = "default",
    triggerClassName = "",
    dropdownClassName = "",
    align = "left",
    textAlign,
    dropdownAlign,
    error = false,
    disabled = false,
    portal = false,
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isUpward, setIsUpward] = useState(false);
    const [dropdownMaxHeight, setDropdownMaxHeight] = useState(240);
    const [portalStyle, setPortalStyle] = useState(null);
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const selectRef = useRef(null);
    const dropdownRef = useRef(null);

    const finalTextAlign = textAlign || align;
    const finalDropdownAlign = dropdownAlign || align;

    const selectedOption = options.find((opt) => opt.value === value);
    const displayText = selectedOption ? selectedOption.label : placeholder;

    const getAvailableSpace = useCallback((triggerEl) => {
        const triggerRect = triggerEl.getBoundingClientRect();
        let topBound = 0;
        let bottomBound = window.innerHeight;

        let parent = triggerEl.parentElement;
        while (parent && parent !== document.documentElement) {
            const { overflowY } = window.getComputedStyle(parent);
            if (
                overflowY === "auto" ||
                overflowY === "scroll" ||
                overflowY === "hidden" ||
                overflowY === "clip"
            ) {
                const parentRect = parent.getBoundingClientRect();
                topBound = Math.max(topBound, parentRect.top);
                bottomBound = Math.min(bottomBound, parentRect.bottom);
            }
            parent = parent.parentElement;
        }

        return {
            spaceAbove: Math.max(0, triggerRect.top - topBound),
            spaceBelow: Math.max(0, bottomBound - triggerRect.bottom),
            triggerRect,
        };
    }, []);

    const checkBoundary = useCallback(() => {
        if (!selectRef.current || !isOpen) return;

        const { spaceAbove, spaceBelow, triggerRect } = portal
            ? (() => {
                  const rect = selectRef.current.getBoundingClientRect();
                  return {
                      spaceAbove: Math.max(0, rect.top),
                      spaceBelow: Math.max(0, window.innerHeight - rect.bottom),
                      triggerRect: rect,
                  };
              })()
            : getAvailableSpace(selectRef.current);
        const optionHeightPx = size === "xs" ? 28 : size === "sm" ? 32 : 40;
        const measuredHeight =
            dropdownRef.current?.getBoundingClientRect().height;
        const dropdownHeight =
            measuredHeight && measuredHeight > 0
                ? measuredHeight
                : Math.min(options.length * optionHeightPx + 12, 15 * 16 + 12);

        const overflowsBelow = spaceBelow < dropdownHeight + 8;
        let shouldUpward = false;
        if (overflowsBelow) {
            shouldUpward =
                spaceAbove >= dropdownHeight + 8 || spaceAbove > spaceBelow;
        }

        setIsUpward(shouldUpward);
        const availableSpace = shouldUpward ? spaceAbove : spaceBelow;
        const nextMaxHeight = Math.max(
            optionHeightPx + 8,
            Math.min(240, availableSpace - 8),
        );
        setDropdownMaxHeight(nextMaxHeight);

        if (portal) {
            const gap = 6;
            const dropdownWidth = Math.max(
                triggerRect.width,
                dropdownRef.current?.offsetWidth || 0,
            );
            const left =
                finalDropdownAlign === "right"
                    ? Math.max(8, triggerRect.right - dropdownWidth)
                    : Math.min(
                          Math.max(8, triggerRect.left),
                          Math.max(8, window.innerWidth - dropdownWidth - 8),
                      );
            setPortalStyle({
                left,
                minWidth: triggerRect.width,
                ...(shouldUpward
                    ? { bottom: window.innerHeight - triggerRect.top + gap }
                    : { top: triggerRect.bottom + gap }),
            });
        }
    }, [
        finalDropdownAlign,
        getAvailableSpace,
        isOpen,
        options.length,
        portal,
        size,
    ]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                selectRef.current &&
                !selectRef.current.contains(event.target) &&
                !dropdownRef.current?.contains(event.target)
            ) {
                setIsOpen(false);
                setHighlightedIndex(-1);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    useLayoutEffect(() => {
        if (isOpen) {
            checkBoundary();
        } else {
            setIsUpward(false);
            setDropdownMaxHeight(240);
            setPortalStyle(null);
            setHighlightedIndex(-1);
        }
    }, [isOpen, checkBoundary]);

    useEffect(() => {
        if (!isOpen) return undefined;

        const handleScroll = (event) => {
            if (dropdownRef.current?.contains(event.target)) return;
            setIsOpen(false);
            setHighlightedIndex(-1);
        };
        const handleResize = () => {
            checkBoundary();
        };

        window.addEventListener("scroll", handleScroll, true);
        window.addEventListener("resize", handleResize);

        return () => {
            window.removeEventListener("scroll", handleScroll, true);
            window.removeEventListener("resize", handleResize);
        };
    }, [isOpen, checkBoundary]);

    const handleSelect = (optionValue) => {
        onChange(optionValue);
        setIsOpen(false);
        setHighlightedIndex(-1);
    };

    const handleKeyDown = (e) => {
        switch (e.key) {
            case "Enter":
            case " ":
                e.preventDefault();
                if (
                    isOpen &&
                    highlightedIndex >= 0 &&
                    highlightedIndex < options.length
                ) {
                    handleSelect(options[highlightedIndex].value);
                } else {
                    setIsOpen(!isOpen);
                    if (!isOpen) {
                        const selectedIdx = options.findIndex(
                            (opt) => opt.value === value,
                        );
                        setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
                    }
                }
                break;
            case "ArrowDown":
                e.preventDefault();
                if (!isOpen) {
                    setIsOpen(true);
                    const selectedIdx = options.findIndex(
                        (opt) => opt.value === value,
                    );
                    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
                } else if (highlightedIndex < options.length - 1) {
                    setHighlightedIndex(highlightedIndex + 1);
                }
                break;
            case "ArrowUp":
                e.preventDefault();
                if (!isOpen) {
                    setIsOpen(true);
                    const selectedIdx = options.findIndex(
                        (opt) => opt.value === value,
                    );
                    setHighlightedIndex(selectedIdx >= 0 ? selectedIdx : 0);
                } else if (highlightedIndex > 0) {
                    setHighlightedIndex(highlightedIndex - 1);
                }
                break;
            case "Escape":
                e.preventDefault();
                setIsOpen(false);
                setHighlightedIndex(-1);
                break;
            default:
                break;
        }
    };

    const getAlignClass = (alignment) => {
        const validAlign = ["left", "center", "right"].includes(alignment)
            ? alignment
            : "left";
        return styles[
            `align${validAlign.charAt(0).toUpperCase() + validAlign.slice(1)}`
        ];
    };

    const textAlignClass = getAlignClass(finalTextAlign);
    const dropdownAlignClass = getAlignClass(finalDropdownAlign);

    const activeDescendantId =
        highlightedIndex >= 0 && highlightedIndex < options.length
            ? `option-${options[highlightedIndex].value}`
            : undefined;

    const isSelectedVal =
        value !== undefined &&
        value !== null &&
        (value !== "" || selectedOption !== undefined);

    const dropdownCls = `${styles.selectDropdown} ${portal ? styles.portal : ""} ${isUpward ? styles.upward : ""} ${finalDropdownAlign === "right" ? styles.alignRight : ""} ${dropdownClassName}`;
    const dropdownStyle = {
        maxHeight: dropdownMaxHeight,
        ...(portal ? portalStyle || { visibility: "hidden" } : null),
    };

    const renderOptions = () => (
        <div
            className={styles.optionsList}
            role="listbox"
            style={{ maxHeight: dropdownMaxHeight }}
        >
            {options.map((option, index) => (
                <button
                    type="button"
                    role="option"
                    key={option.value}
                    id={`option-${option.value}`}
                    aria-selected={option.value === value}
                    className={`${styles.option} ${value === option.value ? styles.selected : ""} ${dropdownAlignClass} ${index === highlightedIndex ? "bg-surface-hover" : ""}`}
                    onClick={() => handleSelect(option.value)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );

    const dropdownNode = isOpen ? (
        <div ref={dropdownRef} className={dropdownCls} style={dropdownStyle}>
            {renderOptions()}
        </div>
    ) : null;

    return (
        <div
            className={`${styles.customSelect} ${size === "sm" ? styles.sm : ""} ${size === "xs" ? styles.xs : ""} ${variant === "outline" ? styles.outline : ""} ${className}`}
            ref={selectRef}
        >
            <button
                id={id}
                type="button"
                role="combobox"
                disabled={disabled}
                aria-expanded={isOpen}
                aria-haspopup="listbox"
                aria-label={placeholder || "选择"}
                aria-activedescendant={activeDescendantId}
                className={`${styles.selectTrigger} ${isOpen ? styles.active : ""} ${isSelectedVal ? styles.hasValue : ""} ${error ? styles.error : ""} ${textAlignClass} ${triggerClassName}`}
                onClick={() => !disabled && setIsOpen(!isOpen)}
                onKeyDown={disabled ? undefined : handleKeyDown}
            >
                <span className={styles.selectText}>{displayText}</span>
                <span
                    className={`${styles.selectArrow} ${isOpen ? styles.rotated : ""}`}
                >
                    <DownIcon />
                </span>
            </button>

            {portal && typeof document !== "undefined"
                ? createPortal(dropdownNode, document.body)
                : dropdownNode}
        </div>
    );
};

export default CustomSelect;

import PropTypes from "prop-types";

/**
 * 无界全幅沉浸式工作台空间壳层：
 * 去掉外层槽与内层硬框套娃，全视口统一 canvas 画布，顶部悬浮唯一灵动岛导航。
 */
const WorkspaceShell = ({
    sidebar,
    layout = "top",
    mobileBottomNav = null,
    children,
}) => (
    <div
        className={`relative flex h-dvh min-w-0 flex-col overflow-hidden bg-canvas ${
            layout === "sidebar" ? "lg:flex-row" : ""
        }`}
    >
        {sidebar}

        <main className="relative z-0 isolate min-h-0 min-w-0 flex-1 overflow-hidden bg-canvas">
            {children}
        </main>

        {mobileBottomNav}
    </div>
);

WorkspaceShell.propTypes = {
    sidebar: PropTypes.node.isRequired,
    layout: PropTypes.oneOf(["top", "sidebar"]),
    mobileBottomNav: PropTypes.node,
    children: PropTypes.node.isRequired,
};

export default WorkspaceShell;

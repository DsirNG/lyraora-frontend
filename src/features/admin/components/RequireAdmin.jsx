/**
 * 后台管理路由守卫：仅登录且 role=ADMIN 的用户可进入。
 * 管理端不挂载用户工作台，未授权时回到独立登录页。
 */
import { Navigate, useLocation } from "react-router-dom";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";
import { useAuthSession } from "@features/auth";

const RequireAdmin = ({ children }) => {
    const location = useLocation();
    const { sessionStatus, userInfo } = useAuthSession();

    if (sessionStatus === "checking") return <PageSkeleton variant="dashboard" />;
    if (sessionStatus === "anonymous") {
        return <Navigate to="/login" replace state={{ from: location }} />;
    }
    if (userInfo?.role !== "ADMIN") {
        return <Navigate to="/login" replace />;
    }

    return children;
};

export default RequireAdmin;

import { lazy } from "react";

const loadSmsReceivePage = () => import("./pages/SmsReceivePage");

export const SmsReceivePage = lazy(loadSmsReceivePage);
export const prefetchSmsReceivePage = () => loadSmsReceivePage();
export { smsService } from "./services/smsService";

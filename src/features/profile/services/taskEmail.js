import { get, post } from "@api";

const url = "/api/profile/task-email";
export const taskEmail = {
    load: () => get(url, undefined, { _silent: true, dedupe: false }),
    send: (action, data = {}) => post(url, { action, ...data }, { _silent: true }),
};

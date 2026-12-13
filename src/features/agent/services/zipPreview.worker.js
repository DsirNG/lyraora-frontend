import { indexZip } from "./zipIndex";
let archive;
let queue = Promise.resolve();
self.onmessage = ({ data: { id, bytes, path } }) => {
    queue = queue
        .then(async () => {
            if (bytes) archive = await indexZip(bytes);
            const value = bytes ? archive.files : await archive.read(path);
            self.postMessage({ id, value });
        })
        .catch(() => self.postMessage({ id, error: true }));
};

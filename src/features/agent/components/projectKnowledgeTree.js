import { createContext, useContext } from "react";

export const ProjectKnowledgeOpenerContext = createContext(null);
export const useProjectKnowledgeOpener = () =>
    useContext(ProjectKnowledgeOpenerContext);

const COLLATOR = new Intl.Collator(["zh-CN", "en"], {
    numeric: true,
    sensitivity: "base",
});

export function createClientRequestId(prefix = "pkb") {
    const rand =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID().replace(/-/g, "")
            : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    return `${prefix}_${rand}`.slice(0, 64);
}

export function computeKnowledgeStats(documents = []) {
    const stats = {
        total: 0,
        proposal: 0,
        confirmed: 0,
        locked: 0,
    };
    for (const doc of documents) {
        if (!doc || typeof doc.path !== "string") continue;
        stats.total += 1;
        if (doc.state === "locked") stats.locked += 1;
        else if (doc.state === "confirmed") stats.confirmed += 1;
        else stats.proposal += 1;
    }
    return stats;
}

export function buildProjectDocumentTree(documents = [], searchQuery = "") {
    const keyword = String(searchQuery || "").trim().toLowerCase();
    const filtered = keyword
        ? documents.filter(
              (doc) =>
                  String(doc?.path || "").toLowerCase().includes(keyword) ||
                  String(doc?.excerpt || "").toLowerCase().includes(keyword),
          )
        : documents;

    const rootFolder = {
        kind: "folder",
        name: "",
        path: "",
        folders: new Map(),
        files: [],
        docCount: 0,
    };

    for (const doc of filtered) {
        if (!doc || typeof doc.path !== "string") continue;
        const segments = doc.path
            .split("/")
            .map((part) => part.trim())
            .filter(Boolean);
        if (segments.length === 0) continue;

        let cursor = rootFolder;
        cursor.docCount += 1;
        for (let idx = 0; idx < segments.length - 1; idx += 1) {
            const folderName = segments[idx];
            const folderPath = segments.slice(0, idx + 1).join("/");
            let child = cursor.folders.get(folderName);
            if (!child) {
                child = {
                    kind: "folder",
                    name: folderName,
                    path: folderPath,
                    folders: new Map(),
                    files: [],
                    docCount: 0,
                };
                cursor.folders.set(folderName, child);
            }
            child.docCount += 1;
            cursor = child;
        }
        const fileName = segments[segments.length - 1];
        cursor.files.push({
            kind: "file",
            name: fileName,
            path: doc.path,
            doc,
        });
    }

    const finalize = (folderNode) => {
        const subFolders = [...folderNode.folders.values()]
            .sort((a, b) => COLLATOR.compare(a.name, b.name))
            .map(finalize);
        const files = [...folderNode.files].sort((a, b) =>
            COLLATOR.compare(a.name, b.name),
        );
        return {
            kind: "folder",
            name: folderNode.name,
            path: folderNode.path,
            docCount: folderNode.docCount,
            children: [...subFolders, ...files],
        };
    };

    return finalize(rootFolder).children;
}

export function collectAllFolderPaths(nodes = [], out = []) {
    for (const node of nodes) {
        if (node.kind === "folder") {
            out.push(node.path);
            collectAllFolderPaths(node.children, out);
        }
    }
    return out;
}

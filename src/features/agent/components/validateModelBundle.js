// Sandbox artifacts are untrusted. Only accept self-contained, bounded triangle meshes.
export function validateModelBundle(bytes) {
    const view = new DataView(bytes);
    const word = pos => view.getUint32(pos, true);
    if (bytes.byteLength > 20*1024*1024 || word(0) !== 0x46546c67 || word(4) !== 2 ||
        word(8) !== bytes.byteLength || word(16) !== 0x4e4f534a || word(12) > 2*1024*1024)
        throw Error("GLB");
    const data = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,word(12))));
    if (data.buffers?.length !== 1 || data.buffers[0].uri !== undefined ||
        data.images?.some(i => i.uri !== undefined || !Number.isInteger(i.bufferView) || !/^image\/(png|jpeg)$/.test(i.mimeType)) ||
        data.extensionsRequired?.length || data.nodes?.length > 2048 || data.images?.length > 128 ||
        data.accessors?.some(a => a.sparse || !Number.isSafeInteger(a.count) || a.count < 0 || a.count > 1500000))
        throw Error("GLB resources");
    let count = 0;
    for (const node of data.nodes) {
        if (node.mesh == null) continue;
        for (const p of data.meshes[node.mesh].primitives) {
            if ((p.mode ?? 4) !== 4 || p.targets || p.extensions) throw Error("GLB primitive");
            count += data.accessors[p.indices ?? p.attributes.POSITION].count;
        }
    }
    if (!count || count > 1500000) throw Error("GLB triangles");
}

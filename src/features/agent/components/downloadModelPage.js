import viewer from "virtual:lyraform-offline";
import { validateModelBundle } from "./validateModelBundle";

export async function modelPage(blob, labels) {
    validateModelBundle(await blob.arrayBuffer());
    const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });
    return new Blob([`<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; connect-src blob: data:">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>LyraForm 3D</title>
<style>body{margin:0;background:#bfb8c5;font:14px system-ui;color:#332639;text-align:center}
main{height:calc(100dvh - 180px)}nav{display:flex;justify-content:center;gap:4px;margin-top:8px}
button{border:none;background:#32273e;color:white;border-radius:18px;padding:9px;cursor:pointer}</style>
<main></main><aside></aside><nav></nav><footer></footer>
<script type="application/json" id="labels">`, JSON.stringify(labels).replaceAll("<","\\u003c"),
        '</script><script type="application/octet-stream" id="model">', base64, "</script><script>",
        viewer.replace(/<\/script/gi, "<\\/script"), "</script>"], { type:"text/html" });
}

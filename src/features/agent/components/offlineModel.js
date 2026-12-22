import { mountModel } from "./modelScene";
import { validateModelBundle } from "./validateModelBundle";

async function open() {
    const labels = JSON.parse(document.getElementById("labels").textContent);
    const bytes = Uint8Array.from(atob(document.getElementById("model").textContent), ch => ch.charCodeAt(0)).buffer;
    validateModelBundle(bytes);
    const scene = await mountModel(document.querySelector("main"), bytes, new AbortController().signal, true);
    document.querySelector("aside").textContent = labels.dimensions + " · " + scene.dimensions + " · " + labels.orbit;
    if (labels.parts) scene.parts(document.querySelector("footer"),labels.parts);
    labels.views.forEach((name, index) => {
        const button = document.createElement("button");
        button.textContent = name;
        button.onclick = () => scene.view(index);
        document.querySelector("nav").appendChild(button);
    });
}
open().catch(() => {
    document.querySelector("aside").textContent = JSON.parse(document.getElementById("labels").textContent).failed;
});

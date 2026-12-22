import { bindParts } from "./modelParts";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export async function mountModel(host, bytes, signal, detailed = false) {
    const { scene: model } = await new GLTFLoader().parseAsync(bytes, "");
    signal.throwIfAborted();
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const dimensions = [size.x, size.z, size.y].map(v => Number((1000 * v).toFixed(2))).join(" × ");
    const scale = 2 / size.length();
    model.position.copy(bounds.getCenter(new THREE.Vector3())).multiplyScalar(-scale);
    model.scale.setScalar(scale);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100);
    const renderer = new THREE.WebGLRenderer({ alpha:true, antialias:true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const grid = new THREE.GridHelper(8, 40, 0x537696, 0x30445e);
    grid.position.y = -size.y * scale / 2 - 0.003;
    const key = new THREE.DirectionalLight(0xfff4de, 2.6);
    key.position.set(4, 6, 3);
    const rim = new THREE.DirectionalLight(0xb9deff, 2);
    rim.position.set(-3, 2, -4);
    if (detailed) {
        key.intensity = 1.35;
        rim.intensity = 1.9;
        scene.add(model, key, rim, new THREE.AmbientLight(0xfffaff, 2.18));
        grid.geometry.dispose();
        grid.material.dispose();
    } else scene.add(model, grid, key, rim, new THREE.HemisphereLight(0xe7f4ff, 0x8397b2, 1.6));
    host.appendChild(renderer.domElement);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.minDistance = 0.5;
    controls.maxDistance = 15;
    const draw = () => renderer.render(scene, camera);
    const view = index => {
        const angle = [0, .72, Math.PI/2, Math.PI, 0][index];
        const close = index === 4;
        const radius = Math.hypot(size.x, size.z) * scale / 2;
        const height = size.y * scale;
        const distance = radius + 1.08 * Math.max(height / 2, radius / camera.aspect)
            / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        controls.target.set(0, close ? height * .39 : 0, 0);
        camera.position.copy(controls.target).addScaledVector(
            new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)), close ? distance * .31 : distance);
        controls.update();
        draw();
    };
    const reset = () => {
        if (detailed) return view(0);
        controls.target.set(0,0,0);
        camera.position.set(2.2, 1.9, 2.4).multiplyScalar(Math.max(1, 1 / camera.aspect));
        controls.update();
        draw();
    };
    function resize() {
        const w = Math.max(host.clientWidth, 1), h = Math.max(host.clientHeight, 1);
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        draw();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    controls.addEventListener("change", draw);
    resize();
    reset();
    let release;
    return { dimensions, reset, view, parts(panel, labels) {
        release?.();
        release = bindParts({ model, scale, renderer, camera, controls, draw, reset }, panel, labels);
    }, dispose() {
        release?.();
        observer.disconnect();
        controls.dispose();
        scene.traverse(item => {
            item.geometry?.dispose();
            for (const material of [item.material].flat()) {
                material?.map?.image?.close?.();
                material?.map?.dispose();
                material?.dispose();
            }
        });
        renderer.dispose();
        renderer.domElement.remove();
    } };
}

import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

export function collectParts(root, labels) {
    root.updateWorldMatrix(true, true);
    const parts = [];
    const origin = new T.Box3().setFromObject(root).getCenter(new T.Vector3());
    root.traverse(mesh => {
        if (!mesh.isMesh || mesh.isSkinnedMesh || mesh.isInstancedMesh) return;
        const index = parts.length;
        const [first, ...rest] = String(mesh.userData.name || mesh.name || "").split("__");
        const group = rest.length ? first : labels.other;
        const title = rest.join(" ") || first || labels.part;
        mesh.geometry.computeBoundingBox();
        const center = mesh.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(mesh.matrixWorld);
        const direction = center.clone().sub(origin);
        const axis = mesh.userData.explodeDirection ?? mesh.geometry.userData.explodeDirection;
        if (Array.isArray(axis) && axis.length === 3 && axis.every(Number.isFinite) && axis.some(Boolean)) {
            direction.fromArray(axis);
        } else {
            const angle = index * 2.39996;
            direction.add(new T.Vector3(Math.cos(angle), .3*Math.sin(angle*2), Math.sin(angle)).multiplyScalar(.14));
        }
        const offset = direction.normalize().multiplyScalar(.54 + .42*center.distanceTo(origin));
        parts.push({ mesh, group, name: (index+1)+" · "+title, offset, center,
            start: mesh.position.clone(), original: mesh.material, world:mesh.matrixWorld.clone() });
    });
    const offsets = new Map(parts.map(p=>[p.mesh,p.offset]));
    for (const part of parts) {
        let parent = part.mesh.parent;
        while (parent && !offsets.has(parent)) parent = parent.parent;
        const delta = part.offset.clone();
        if (parent) delta.sub(offsets.get(parent));
        part.local = delta.applyMatrix3(new T.Matrix3().setFromMatrix4(part.mesh.parent.matrixWorld).invert());
    }
    return parts;
}

export function bindParts({model, scale, renderer, camera, controls, draw, reset}, host, labels) {
    const parts = collectParts(model, labels);
    if (!parts.length) return () => {};
    const bar = document.createElement("div");
    bar.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px;font:13px system-ui";
    host.append(bar);
    const add = (tag, title, fn) => {
        const el = document.createElement(tag);
        el.setAttribute("aria-label", title);
        el.title = title;
        el.style.cssText = "border:1px solid #8886;border-radius:9px;padding:6px 9px;color:inherit;background:transparent;cursor:pointer;max-width:100%";
        if (tag === "button") {
            el.type = "button";
            el.textContent = title;
            el.onclick = fn;
        }
        el.style.opacity="1";
        bar.append(el);
        return el;
    };
    let amount=0, selected, solo=false, frame=0, pointer, active=false;
    const hidden = new Set();
    const visible = new Map(parts.map(p=>[p,p.mesh.visible]));
    const canvas = renderer.domElement;
    const style=document.createElement("style");
    bar.className="lyraform-parts";
    style.textContent=".lyraform-parts button:disabled{opacity:.45!important;cursor:default!important}.lyraform-parts button:hover:not(:disabled),.lyraform-parts [aria-expanded=true]{background:#8883!important}.lyraform-parts option,.lyraform-parts optgroup{background:Canvas;color:CanvasText}";
    host.append(style);
    const toggle = add("button", labels.parts+" · "+parts.length, () => {
        active = !active;
        toggle.setAttribute("aria-expanded",String(active));
        for (const child of [...bar.children].slice(1)) child.hidden = !active;
        if (!active) restore();
    });
    const explode = add("button", labels.explode, () => animate(1));
    const assemble = add("button", labels.assemble, () => { clearSelection(); animate(0); });
    const range = add("input",labels.distance);
    range.type="range"; range.min=0; range.max=100; range.value=0;
    range.style.width="110px";
    range.oninput=()=>{ stop(); if (solo) clearSelection(); spread(Number(range.value)/100); };
    const output = add("output",labels.distance);
    output.textContent="0%";
    const play = add("button",labels.play,()=> frame ? stop() : animate(1,true));
    const list = add("select",labels.part);
    list.style.maxWidth="190px";
    list.add(new Option(labels.all,""));
    const groups = new Map();
    parts.forEach((p,i)=>{
        if (!groups.has(p.group)) {
            const group=document.createElement("optgroup");
            group.label=p.group;
            groups.set(p.group,group);
            list.append(group);
        }
        const option=new Option(p.name,String(i));
        p.option=option;
        groups.get(p.group).append(option);
    });
    list.onchange=()=>choose(parts[list.value]);
    const hide = add("button",labels.hide,()=>{
        if (solo) choose(selected);
        if (!selected) return;
        hidden.add(selected);
        selected.option.textContent="◌ "+selected.name;
        selected.mesh.visible=false;
        choose(null);
    });
    const focus = add("button",labels.solo,()=>{
        if (!selected) return;
        stop();
        solo=true;
        for (const p of parts) p.mesh.visible=p===selected;
        for (let parent=selected.mesh.parent; parent && parent!==model; parent=parent.parent) {
            parent.visible=true;
            if (parent.isMesh) parent.layers.disable(0);
        }
        unmark();
        const bounds=selected.mesh.geometry.boundingBox.clone().applyMatrix4(selected.mesh.matrixWorld);
        bounds.getCenter(controls.target);
        const distance=bounds.getSize(new T.Vector3()).length()*1.75*Math.max(1,1/camera.aspect);
        controls.minDistance=.002;
        camera.near=.0001;
        camera.updateProjectionMatrix();
        camera.position.copy(controls.target).add(new T.Vector3(0,0,Math.max(.005,distance)));
        controls.update();draw();
    });
    const download=add("button",labels.export,async()=>{
        const p=selected;
        if (!p) return;
        download.disabled=true;
        try {
            const copy=new T.Mesh(p.mesh.geometry,p.original);
            copy.name=p.name;
            copy.applyMatrix4(new T.Matrix4().makeScale(1/scale,1/scale,1/scale).multiply(p.world));
            copy.position.sub(new T.Box3().setFromObject(copy).getCenter(new T.Vector3()));
            const bytes=await new GLTFExporter().parseAsync(copy,{binary:true});
            const link=document.createElement("a");
            link.href=URL.createObjectURL(new Blob([bytes],{type:"model/gltf-binary"}));
            link.download=p.name.replace(/[^\p{L}\p{N}._-]/gu,"_")+".glb";
            link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        } catch { download.textContent=labels.failed; }
        finally { download.disabled=!selected; }
    });
    add("button",labels.restore,restore);
    if (parts.length===1) {
        for (const el of [explode,assemble,range,play]) el.disabled=true;
        output.textContent=labels.single;
    }
    function stop(){
        cancelAnimationFrame(frame);frame=0;play.textContent=labels.play;
    }
    function spread(t){
        amount=t;
        range.value=String(Math.round(t*100));
        output.textContent=range.value+"%";
        for (const p of parts) p.mesh.position.copy(p.start).addScaledVector(p.local,t);
        const direction=camera.position.clone().sub(controls.target).normalize();
        camera.position.copy(controls.target).addScaledVector(direction,(3.35+3.3*t)*Math.max(1,1/camera.aspect));
        controls.update();draw();
    }
    function animate(end,loop=false){
        stop();
        if (solo) clearSelection();
        controls.target.set(0,0,0);
        const from=amount, start=performance.now();
        play.textContent=labels.stop;
        function tick(now){
            const t=Math.min(1,(now-start)/(loop?1900:720));
            spread(from+(end-from)*(.5-.5*Math.cos(Math.PI*t)));
            if(t<1) frame=requestAnimationFrame(tick);
            else if(loop) animate(1-end,true);
            else {stop();if (end===0) reset();}
        }
        frame=requestAnimationFrame(tick);
    }
    function unmark(){
        if (!selected) return;
        if (selected.mesh.material!==selected.original) {
            for(const m of [selected.mesh.material].flat()) m.dispose();
            selected.mesh.material=selected.original;
        }
    }
    function choose(p){
        unmark();
        if (solo) {
            solo=false;
            for (const item of parts) {
                item.mesh.layers.enable(0);
                item.mesh.visible=!hidden.has(item) && visible.get(item);
            }
            controls.minDistance=.5;camera.near=.01;camera.updateProjectionMatrix();reset();
            if (amount) spread(amount);
        }
        selected=p;
        list.value=p ? String(parts.indexOf(p)) : "";
        hide.disabled=focus.disabled=download.disabled=!p;
        download.textContent=labels.export;
        if (p) {
            hidden.delete(p);p.mesh.visible=true;p.option.textContent=p.name;
            const highlight=m=>{
                const copy=m.clone();
                if(copy.emissive) copy.emissive.setHex(0x9b5200);
                else copy.color?.setHex(0xffbb44);
                return copy;
            };
            p.mesh.material=Array.isArray(p.original)?p.original.map(highlight):highlight(p.original);
        }
        draw();
    }
    function clearSelection(){
        hidden.clear();
        for(const p of parts){p.mesh.visible=visible.get(p);p.option.textContent=p.name;}
        choose(null);
    }
    function restore(){
        stop();clearSelection();if(parts.length>1) spread(0);reset();
    }
    function down(e){pointer=[e.clientX,e.clientY];}
    function up(e){
        if (!active || !pointer || e.button!==0 || Math.hypot(e.clientX-pointer[0],e.clientY-pointer[1])>4) return;
        const box=canvas.getBoundingClientRect();
        const ray=new T.Raycaster();
        ray.setFromCamera({x:(e.clientX-box.left)*2/box.width-1,y:1-(e.clientY-box.top)*2/box.height},camera);
        const hit=ray.intersectObjects(parts.filter(p=>p.mesh.visible).map(p=>p.mesh),false)[0];
        choose(parts.find(p=>p.mesh===hit?.object));
    }
    canvas.addEventListener("pointerdown",down);
    canvas.addEventListener("pointerup",up);
    choose(null);
    for(const child of [...bar.children].slice(1)) child.hidden=true;
    return ()=>{if(active) restore();stop();unmark();canvas.removeEventListener("pointerdown",down);canvas.removeEventListener("pointerup",up);bar.remove();style.remove();};
}

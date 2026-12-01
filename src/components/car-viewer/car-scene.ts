// Imperative Three.js scene for the car viewer. React owns the state; this class owns
// the GPU resources and turns state (hover, selection, heat colours, x-ray) into
// material changes.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutlinePass } from "three/addons/postprocessing/OutlinePass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { partIdFromObjectName } from "@/config/parts";
import { buildPlaceholderCar } from "./placeholder-car";

export interface ModelInfo {
    source: "glb" | "placeholder";
    /** Part IDs that have at least one mesh in the loaded model. */
    partIds: string[];
}

export interface CarSceneCallbacks {
    onHover: (partId: string | null) => void;
    onPointerMove: (clientX: number, clientY: number) => void;
    onSelect: (partId: string | null) => void;
    onModelReady: (info: ModelInfo) => void;
}

interface MaterialSnapshot {
    color: THREE.Color | null;
    emissive: THREE.Color | null;
    emissiveIntensity: number;
    opacity: number;
    transparent: boolean;
    depthWrite: boolean;
}

interface MeshEntry {
    mesh: THREE.Mesh;
    materials: THREE.Material[];
    original: MaterialSnapshot[];
}

type ColouredMaterial = THREE.Material & { color?: THREE.Color; emissive?: THREE.Color; emissiveIntensity?: number };

const DEFAULT_TARGET = new THREE.Vector3(0, 0.6, 0);
const DEFAULT_CAMERA = new THREE.Vector3(5.2, 2.4, 6.2);
const CAR_LENGTH = 4.6;
const XRAY_OPACITY = 0.12;
const GHOST_OPACITY = 0.3;

function snapshot(material: ColouredMaterial): MaterialSnapshot {
    return {
        color: material.color ? material.color.clone() : null,
        emissive: material.emissive ? material.emissive.clone() : null,
        emissiveIntensity: material.emissiveIntensity ?? 1,
        opacity: material.opacity,
        transparent: material.transparent,
        depthWrite: material.depthWrite,
    };
}

function easeInOut(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function backgroundTexture(isDark: boolean): THREE.CanvasTexture {
    const width = 512;
    const height = 512;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    const gradient = ctx.createRadialGradient(width / 2, height * 0.38, 0, width / 2, height * 0.38, width * 0.75);
    const stops = isDark ? ["#3a3d42", "#232427", "#1b1c1e"] : ["#ffffff", "#eef0f3", "#e2e5ea"];
    gradient.addColorStop(0, stops[0]);
    gradient.addColorStop(0.55, stops[1]);
    gradient.addColorStop(1, stops[2]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function outline(size: THREE.Vector2, scene: THREE.Scene, camera: THREE.Camera, selected: boolean): OutlinePass {
    const pass = new OutlinePass(size, scene, camera);
    pass.visibleEdgeColor.set("#479ef5");
    pass.hiddenEdgeColor.set(selected ? "#2f7fd6" : "#1f5fa8");
    pass.edgeStrength = selected ? 6 : 4;
    pass.edgeGlow = selected ? 0.6 : 0.2;
    pass.edgeThickness = selected ? 2 : 1.2;
    pass.pulsePeriod = selected ? 2.2 : 0;
    return pass;
}

function blobShadowTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(0,0,0,0.55)");
    gradient.addColorStop(0.55, "rgba(0,0,0,0.25)");
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(canvas);
}

export class CarScene {
    private readonly renderer: THREE.WebGLRenderer;
    private readonly composer: EffectComposer;
    private readonly hoverOutline: OutlinePass;
    private readonly selectedOutline: OutlinePass;
    private background: THREE.Texture | null = null;
    private readonly scene = new THREE.Scene();
    private readonly camera: THREE.PerspectiveCamera;
    private readonly controls: OrbitControls;
    private readonly raycaster = new THREE.Raycaster();
    private readonly pointer = new THREE.Vector2();
    private readonly resizeObserver: ResizeObserver;
    private readonly disposables: { dispose: () => void }[] = [];

    private car: THREE.Object3D | null = null;
    private parts = new Map<string, MeshEntry[]>();
    private body: MeshEntry[] = [];
    private pickTargets: THREE.Object3D[] = [];

    private pointerInside = false;
    private pointerDirty = false;
    private pointerDown: { x: number; y: number } | null = null;

    private hovered: string | null = null;
    private externalHover: string | null = null;
    private selected: string | null = null;
    private heat: ReadonlyMap<string, string> | null = null;
    private xray = false;
    private selectedOccluded = false;

    private tween: {
        start: number;
        duration: number;
        targetFrom: THREE.Vector3;
        targetTo: THREE.Vector3;
        cameraFrom: THREE.Vector3;
        cameraTo: THREE.Vector3;
    } | null = null;

    private disposed = false;

    constructor(
        private readonly container: HTMLElement,
        private readonly callbacks: CarSceneCallbacks,
    ) {
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        // Neutral tone mapping keeps the heat colours close to the legend.
        this.renderer.toneMapping = THREE.NeutralToneMapping;
        this.renderer.domElement.style.display = "block";
        this.renderer.domElement.style.touchAction = "none";
        container.appendChild(this.renderer.domElement);

        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const environment = new RoomEnvironment();
        const envTarget = pmrem.fromScene(environment, 0.04);
        this.scene.environment = envTarget.texture;
        this.disposables.push(envTarget, pmrem);
        environment.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) (obj as THREE.Mesh).geometry.dispose();
        });

        this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
        this.camera.position.copy(DEFAULT_CAMERA);

        // Post-processing: scene, then blue outlines for the selected and hovered parts.
        const size = new THREE.Vector2(1, 1);
        this.composer = new EffectComposer(
            this.renderer,
            new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }),
        );
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.selectedOutline = outline(size, this.scene, this.camera, true);
        this.hoverOutline = outline(size, this.scene, this.camera, false);
        this.composer.addPass(this.selectedOutline);
        this.composer.addPass(this.hoverOutline);
        this.composer.addPass(new OutputPass());
        this.setTheme(false);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.target.copy(DEFAULT_TARGET);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.08;
        this.controls.minDistance = 2.5;
        this.controls.maxDistance = 14;
        this.controls.maxPolarAngle = Math.PI * 0.49;
        this.controls.enablePan = false;
        this.controls.autoRotate = true;
        this.controls.autoRotateSpeed = 0.6;
        this.controls.addEventListener("start", this.stopAutoRotate);
        this.controls.addEventListener("end", this.updateOcclusion);

        const key = new THREE.DirectionalLight(0xffffff, 1.6);
        key.position.set(4, 6, 3);
        this.scene.add(key, new THREE.HemisphereLight(0xffffff, 0x404650, 0.5));

        const shadowTexture = blobShadowTexture();
        const shadow = new THREE.Mesh(
            new THREE.PlaneGeometry(CAR_LENGTH * 1.25, CAR_LENGTH * 0.62),
            new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }),
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.y = 0.002;
        this.scene.add(shadow);
        this.disposables.push(shadowTexture, shadow.geometry, shadow.material);

        const canvas = this.renderer.domElement;
        canvas.addEventListener("pointermove", this.handlePointerMove);
        canvas.addEventListener("pointerleave", this.handlePointerLeave);
        canvas.addEventListener("pointerdown", this.handlePointerDown);
        canvas.addEventListener("pointerup", this.handlePointerUp);

        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(container);
        this.resize();

        this.renderer.setAnimationLoop(this.frame);
    }

    // ---------------------------------------------------------------- model

    async loadModel(url: string, dracoPath: string): Promise<void> {
        let root: THREE.Object3D;
        let source: ModelInfo["source"] = "glb";
        try {
            const draco = new DRACOLoader().setDecoderPath(dracoPath);
            const loader = new GLTFLoader().setDRACOLoader(draco);
            const gltf = await loader.loadAsync(url);
            draco.dispose();
            root = gltf.scene;
            this.normalise(root);
        } catch {
            // No model at that URL yet (or it failed to parse): use the stand-in car.
            root = buildPlaceholderCar();
            source = "placeholder";
        }
        if (this.disposed) {
            this.disposeObject(root);
            return;
        }
        this.setCar(root);
        this.callbacks.onModelReady({ source, partIds: [...this.parts.keys()] });
    }

    /** Scale to a standard length, centre on the origin and sit on the ground. */
    private normalise(root: THREE.Object3D) {
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const longest = Math.max(size.x, size.z) || 1;
        root.scale.multiplyScalar(CAR_LENGTH / longest);
        root.updateMatrixWorld(true);
        box.setFromObject(root);
        const centre = box.getCenter(new THREE.Vector3());
        root.position.x -= centre.x;
        root.position.z -= centre.z;
        root.position.y -= box.min.y;
    }

    private resolvePartId(obj: THREE.Object3D, root: THREE.Object3D): string | undefined {
        let current: THREE.Object3D | null = obj;
        while (current) {
            const id = (current.userData.partId as string | undefined) ?? partIdFromObjectName(current.name);
            if (id) return id;
            if (current === root) break;
            current = current.parent;
        }
        return undefined;
    }

    private setCar(root: THREE.Object3D) {
        if (this.car) {
            this.scene.remove(this.car);
            this.disposeObject(this.car);
        }
        this.car = root;
        this.parts = new Map();
        this.body = [];
        this.pickTargets = [];

        root.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            // Clone materials so changing one part never repaints another that shared it.
            const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            const materials = source.map((m) => m.clone());
            mesh.material = Array.isArray(mesh.material) ? materials : materials[0];
            const entry: MeshEntry = { mesh, materials, original: materials.map((m) => snapshot(m as ColouredMaterial)) };

            const partId = this.resolvePartId(mesh, root);
            if (partId) {
                mesh.userData.partId = partId;
                const list = this.parts.get(partId) ?? [];
                list.push(entry);
                this.parts.set(partId, list);
            } else {
                this.body.push(entry);
            }
            this.pickTargets.push(mesh);
        });

        this.scene.add(root);
        this.applyState();
    }

    // ---------------------------------------------------------------- state from React

    setHeat(heat: ReadonlyMap<string, string> | null) {
        this.heat = heat;
        this.applyState();
    }

    setXray(enabled: boolean) {
        this.xray = enabled;
        this.applyState();
    }

    setExternalHover(partId: string | null) {
        this.externalHover = partId;
        this.applyState();
    }

    setSelected(partId: string | null) {
        if (partId === this.selected) return;
        this.selected = partId;
        this.stopAutoRotate();
        const centre = partId ? this.partCentre(partId) : null;
        this.flyTo(centre ?? DEFAULT_TARGET, centre ? 0.75 : 1);
        this.applyState();
    }

    resetView() {
        this.stopAutoRotate();
        this.tween = {
            start: performance.now(),
            duration: 800,
            targetFrom: this.controls.target.clone(),
            targetTo: DEFAULT_TARGET.clone(),
            cameraFrom: this.camera.position.clone(),
            cameraTo: DEFAULT_CAMERA.clone(),
        };
    }

    setTheme(isDark: boolean) {
        this.background?.dispose();
        this.background = backgroundTexture(isDark);
        this.scene.background = this.background;
    }

    // ---------------------------------------------------------------- visuals

    private applyState() {
        const hoverId = this.hovered ?? this.externalHover;
        this.selectedOutline.selectedObjects = this.selected ? (this.parts.get(this.selected) ?? []).map((e) => e.mesh) : [];
        this.hoverOutline.selectedObjects =
            hoverId && hoverId !== this.selected ? (this.parts.get(hoverId) ?? []).map((e) => e.mesh) : [];

        for (const [partId, entries] of this.parts) {
            const heatColour = this.heat?.get(partId);
            for (const entry of entries) {
                entry.materials.forEach((material, i) => {
                    const m = material as ColouredMaterial;
                    const original = entry.original[i];
                    if (m.color && original.color) {
                        if (heatColour) m.color.set(heatColour);
                        else m.color.copy(original.color);
                    }
                });
            }
        }

        const bodyOpacity = this.xray ? XRAY_OPACITY : this.selected && this.selectedOccluded ? GHOST_OPACITY : 1;
        for (const entry of this.body) {
            entry.materials.forEach((material, i) => {
                const original = entry.original[i];
                const opacity = Math.min(original.opacity, bodyOpacity);
                const faded = bodyOpacity < 1;
                if (material.transparent !== (faded || original.transparent)) {
                    material.transparent = faded || original.transparent;
                    material.needsUpdate = true;
                }
                material.opacity = opacity;
                material.depthWrite = faded ? false : original.depthWrite;
            });
        }
    }

    private partCentre(partId: string): THREE.Vector3 | null {
        const entries = this.parts.get(partId);
        if (!entries?.length) return null;
        const box = new THREE.Box3();
        for (const entry of entries) box.expandByObject(entry.mesh);
        return box.getCenter(new THREE.Vector3());
    }

    /** Move the orbit target to a point, keeping the viewing angle; optionally zoom. */
    private flyTo(target: THREE.Vector3, zoom: number) {
        const offset = this.camera.position.clone().sub(this.controls.target);
        const distance = THREE.MathUtils.clamp(offset.length() * zoom, 3.2, 12);
        offset.setLength(distance);
        this.tween = {
            start: performance.now(),
            duration: 700,
            targetFrom: this.controls.target.clone(),
            targetTo: target.clone(),
            cameraFrom: this.camera.position.clone(),
            cameraTo: target.clone().add(offset),
        };
    }

    /** Fade the body when the selected part is hidden behind it from this angle. */
    private readonly updateOcclusion = () => {
        // Hidden only if every mesh of the part (all four tyres, say) is behind the body.
        let occluded = false;
        const entries = this.selected ? this.parts.get(this.selected) : undefined;
        if (entries?.length) {
            occluded = entries.every((entry) => {
                const centre = new THREE.Box3().setFromObject(entry.mesh).getCenter(new THREE.Vector3());
                const direction = centre.clone().sub(this.camera.position);
                const distance = direction.length();
                this.raycaster.set(this.camera.position, direction.normalize());
                const hit = this.raycaster.intersectObjects(this.pickTargets, false)[0];
                return Boolean(hit && hit.distance < distance - 0.01 && !hit.object.userData.partId);
            });
        }
        if (occluded !== this.selectedOccluded) {
            this.selectedOccluded = occluded;
            this.applyState();
        }
    };

    // ---------------------------------------------------------------- input

    private readonly stopAutoRotate = () => {
        this.controls.autoRotate = false;
    };

    private readonly handlePointerMove = (event: PointerEvent) => {
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
        this.pointerInside = true;
        this.pointerDirty = true;
        this.callbacks.onPointerMove(event.clientX, event.clientY);
    };

    private readonly handlePointerLeave = () => {
        this.pointerInside = false;
        this.setHovered(null);
    };

    private readonly handlePointerDown = (event: PointerEvent) => {
        this.pointerDown = { x: event.clientX, y: event.clientY };
    };

    private readonly handlePointerUp = (event: PointerEvent) => {
        const start = this.pointerDown;
        this.pointerDown = null;
        if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return; // a drag, not a click
        this.handlePointerMove(event);
        this.callbacks.onSelect(this.pick());
    };

    private pick(): string | null {
        if (!this.car) return null;
        this.raycaster.setFromCamera(this.pointer, this.camera);
        // In x-ray mode the body is see-through, so only parts can be picked.
        const targets = this.xray ? this.pickTargets.filter((obj) => obj.userData.partId) : this.pickTargets;
        const hit = this.raycaster.intersectObjects(targets, false)[0];
        return (hit?.object.userData.partId as string | undefined) ?? null;
    }

    private setHovered(partId: string | null) {
        if (partId === this.hovered) return;
        this.hovered = partId;
        this.renderer.domElement.style.cursor = partId ? "pointer" : "grab";
        this.applyState();
        this.callbacks.onHover(partId);
    }

    // ---------------------------------------------------------------- loop

    private readonly frame = () => {

        if (this.tween) {
            const t = Math.min(1, (performance.now() - this.tween.start) / this.tween.duration);
            const k = easeInOut(t);
            this.controls.target.lerpVectors(this.tween.targetFrom, this.tween.targetTo, k);
            this.camera.position.lerpVectors(this.tween.cameraFrom, this.tween.cameraTo, k);
            if (t >= 1) {
                this.tween = null;
                this.updateOcclusion();
            }
        }
        this.controls.update();

        if (this.pointerDirty && this.pointerInside && !this.pointerDown) {
            this.pointerDirty = false;
            this.setHovered(this.pick());
        }

        this.composer.render();
    };

    private resize() {
        const width = this.container.clientWidth || 1;
        const height = this.container.clientHeight || 1;
        this.renderer.setSize(width, height, false);
        this.composer.setPixelRatio(this.renderer.getPixelRatio());
        this.composer.setSize(width, height);
        this.renderer.domElement.style.width = "100%";
        this.renderer.domElement.style.height = "100%";
        this.camera.aspect = width / height;
        // Keep the whole car in frame on narrow viewports.
        this.camera.fov = width / height < 1 ? 46 : 32;
        this.camera.updateProjectionMatrix();
    }

    // ---------------------------------------------------------------- cleanup

    private disposeObject(root: THREE.Object3D) {
        root.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.geometry.dispose();
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const material of materials) {
                for (const value of Object.values(material)) {
                    if (value instanceof THREE.Texture) value.dispose();
                }
                material.dispose();
            }
        });
    }

    dispose() {
        this.disposed = true;
        this.renderer.setAnimationLoop(null);
        this.resizeObserver.disconnect();
        const canvas = this.renderer.domElement;
        canvas.removeEventListener("pointermove", this.handlePointerMove);
        canvas.removeEventListener("pointerleave", this.handlePointerLeave);
        canvas.removeEventListener("pointerdown", this.handlePointerDown);
        canvas.removeEventListener("pointerup", this.handlePointerUp);
        this.controls.removeEventListener("start", this.stopAutoRotate);
        this.controls.removeEventListener("end", this.updateOcclusion);
        this.controls.dispose();
        if (this.car) this.disposeObject(this.car);
        for (const item of this.disposables) item.dispose();
        this.background?.dispose();
        this.hoverOutline.dispose();
        this.selectedOutline.dispose();
        this.composer.dispose();
        this.renderer.dispose();
        canvas.remove();
    }
}

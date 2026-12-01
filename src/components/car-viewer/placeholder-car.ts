// A stand-in car built from primitives, used until a real model is placed at
// public/models/car.glb. Every interactive object is named with its part ID
// (see src/config/parts.ts), exactly as a Blender export should be, so the
// viewer treats this and a real .glb the same way.
//
// Axes: +X is the front of the car, +Y is up, the car's width runs along Z.

import * as THREE from "three";

const WHEEL_X = 1.35;
const WHEEL_Z = 0.8;
const WHEEL_RADIUS = 0.36;

function paint() {
    return new THREE.MeshPhysicalMaterial({
        color: "#8a9099",
        metalness: 0.55,
        roughness: 0.32,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
    });
}

function glass() {
    return new THREE.MeshPhysicalMaterial({
        color: "#101820",
        metalness: 0.1,
        roughness: 0.05,
        transparent: true,
        opacity: 0.85,
    });
}

function metal(color: string, roughness = 0.4, metalness = 0.85) {
    return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}

function matte(color: string, roughness = 0.8) {
    return new THREE.MeshStandardMaterial({ color, metalness: 0.05, roughness });
}

function named<T extends THREE.Object3D>(obj: T, name: string): T {
    obj.name = name;
    return obj;
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, name = "") {
    return named(new THREE.Mesh(geometry, material), name);
}

/** Side profile of the body, extruded across the width with rounded edges. */
function buildBody(): THREE.Group {
    const group = named(new THREE.Group(), "Body");

    const s = new THREE.Shape();
    s.moveTo(-2.15, 0.4);
    s.lineTo(-WHEEL_X - 0.52, 0.4);
    s.absarc(-WHEEL_X, 0.4, 0.52, Math.PI, 0, true);
    s.lineTo(WHEEL_X - 0.52, 0.4);
    s.absarc(WHEEL_X, 0.4, 0.52, Math.PI, 0, true);
    s.lineTo(2.12, 0.4);
    s.quadraticCurveTo(2.25, 0.45, 2.24, 0.62);
    s.lineTo(2.18, 0.78);
    s.quadraticCurveTo(1.9, 0.88, 1.0, 0.95);
    s.lineTo(0.2, 1.33);
    s.quadraticCurveTo(-0.35, 1.39, -0.95, 1.33);
    s.lineTo(-1.65, 0.98);
    s.lineTo(-2.12, 0.95);
    s.quadraticCurveTo(-2.24, 0.9, -2.22, 0.7);
    s.lineTo(-2.15, 0.4);

    const depth = 1.6;
    const shell = new THREE.ExtrudeGeometry(s, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.1,
        bevelSegments: 5,
        curveSegments: 24,
    });
    shell.translate(0, 0, -depth / 2);
    group.add(mesh(shell, paint(), "BodyShell"));

    // Dark wheel wells so you can't see through the arches.
    for (const x of [-WHEEL_X, WHEEL_X]) {
        const well = mesh(new THREE.BoxGeometry(1.0, 0.45, 1.3), matte("#16181b", 0.95), "WheelWell");
        well.position.set(x, 0.62, 0);
        group.add(well);
    }

    // Rear window and side windows (body glass, not interactive).
    const rear = mesh(new THREE.BoxGeometry(0.78, 0.015, 1.45), glass(), "RearWindow");
    rear.position.set(-1.33, 1.25, 0);
    rear.rotation.z = Math.atan2(0.35, 0.7);
    group.add(rear);

    const side = new THREE.Shape();
    side.moveTo(0.92, 0.98);
    side.lineTo(0.22, 1.27);
    side.quadraticCurveTo(-0.35, 1.31, -0.92, 1.27);
    side.lineTo(-1.55, 0.98);
    side.lineTo(0.92, 0.98);
    const sideGeometry = new THREE.ShapeGeometry(side, 16);
    for (const sign of [1, -1]) {
        const win = mesh(sideGeometry, glass(), "SideWindow");
        win.position.z = sign * (depth / 2 + 0.1 + 0.004);
        if (sign < 0) win.rotation.y = Math.PI;
        if (sign < 0) win.scale.x = -1;
        group.add(win);
    }

    // Grille and mirrors.
    const grille = mesh(new THREE.BoxGeometry(0.03, 0.14, 0.7), matte("#121417", 0.6), "Grille");
    grille.position.set(2.32, 0.55, 0);
    group.add(grille);
    for (const sign of [1, -1]) {
        const mirror = mesh(new THREE.BoxGeometry(0.14, 0.08, 0.14), paint(), "Mirror");
        mirror.position.set(0.85, 1.02, sign * 0.97);
        group.add(mirror);
    }

    return group;
}

function buildWindscreen(): THREE.Mesh {
    // Sits just outside the windscreen line (1.0, 0.95) -> (0.2, 1.33), offset by the bevel.
    const screen = mesh(new THREE.BoxGeometry(0.84, 0.015, 1.45), glass(), "WINDSCREEN");
    screen.position.set(0.645, 1.235, 0);
    screen.rotation.z = -Math.atan2(0.38, 0.8);
    return screen;
}

function tyreGeometry(): THREE.LatheGeometry {
    const inner = 0.24;
    const outer = WHEEL_RADIUS;
    const half = 0.12;
    const corner = 0.045;
    const pts: THREE.Vector2[] = [new THREE.Vector2(inner, -half)];
    for (let i = 0; i <= 6; i++) {
        const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
        pts.push(new THREE.Vector2(outer - corner + Math.cos(a) * corner, -half + corner + Math.sin(a) * corner));
    }
    for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * (Math.PI / 2);
        pts.push(new THREE.Vector2(outer - corner + Math.cos(a) * corner, half - corner + Math.sin(a) * corner));
    }
    pts.push(new THREE.Vector2(inner, half), new THREE.Vector2(inner, -half));
    const geometry = new THREE.LatheGeometry(pts, 48);
    geometry.rotateX(Math.PI / 2);
    return geometry;
}

function buildWheel(x: number, z: number, axle: "FRONT" | "REAR"): THREE.Group {
    const side = z > 0 ? "R" : "L";
    const out = Math.sign(z);
    const wheel = named(new THREE.Group(), `Wheel_${axle}_${side}`);
    wheel.position.set(x, WHEEL_RADIUS, z);

    const tyreMaterial = matte("#1b1d20", 0.9);
    tyreMaterial.side = THREE.DoubleSide;
    wheel.add(mesh(tyreGeometry(), tyreMaterial, `TYRES_${axle}_${side}`));

    // Rim: hub, ring and five spokes, open enough to show the brake behind it.
    const rim = named(new THREE.Group(), "Rim");
    rim.position.z = out * 0.06;
    const chrome = metal("#d5d9de", 0.25, 1);
    const hub = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 20), chrome, "RimHub");
    hub.rotation.x = Math.PI / 2;
    rim.add(hub);
    rim.add(mesh(new THREE.TorusGeometry(0.228, 0.02, 10, 48), chrome, "RimRing"));
    for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const spoke = mesh(new THREE.BoxGeometry(0.19, 0.035, 0.025), chrome, "RimSpoke");
        spoke.position.set(Math.cos(angle) * 0.13, Math.sin(angle) * 0.13, 0);
        spoke.rotation.z = angle;
        rim.add(spoke);
    }
    wheel.add(rim);

    // Brake disc and caliper share one part ID per axle.
    const brakeId = `BRAKES_${axle}_${side}`;
    const brake = named(new THREE.Group(), brakeId);
    brake.position.z = out * -0.01;
    const disc = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.022, 40), metal("#8d9399", 0.45, 0.9), `${brakeId}_Disc`);
    disc.rotation.x = Math.PI / 2;
    brake.add(disc);
    const caliperAngle = 2.1;
    const caliper = mesh(new THREE.BoxGeometry(0.1, 0.15, 0.075), metal("#c4262e", 0.4, 0.3), `${brakeId}_Caliper`);
    caliper.position.set(Math.cos(caliperAngle) * 0.17, Math.sin(caliperAngle) * 0.17, out * 0.01);
    caliper.rotation.z = caliperAngle - Math.PI / 2;
    brake.add(caliper);
    wheel.add(brake);

    return wheel;
}

class Helix extends THREE.Curve<THREE.Vector3> {
    constructor(
        private readonly radius: number,
        private readonly height: number,
        private readonly turns: number,
    ) {
        super();
    }

    override getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
        const a = t * this.turns * Math.PI * 2;
        return target.set(Math.cos(a) * this.radius, t * this.height, Math.sin(a) * this.radius);
    }
}

function buildSuspension(): THREE.Group {
    const group = named(new THREE.Group(), "SUSPENSION");
    const springGeometry = new THREE.TubeGeometry(new Helix(0.07, 0.42, 6), 240, 0.013, 6, false);
    const springMaterial = metal("#3f8f8a", 0.35, 0.6);
    const damperMaterial = metal("#2c2f33", 0.5, 0.8);
    const armMaterial = metal("#4a4f56", 0.55, 0.7);

    for (const x of [-WHEEL_X, WHEEL_X]) {
        for (const sign of [1, -1]) {
            const corner = named(new THREE.Group(), `SUSPENSION_${x > 0 ? "F" : "R"}${sign > 0 ? "R" : "L"}`);
            const spring = mesh(springGeometry, springMaterial, "Spring");
            spring.position.set(x, 0.4, sign * 0.55);
            corner.add(spring);
            const damper = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.5, 14), damperMaterial, "Damper");
            damper.position.set(x, 0.62, sign * 0.55);
            corner.add(damper);
            const arm = mesh(new THREE.BoxGeometry(0.07, 0.04, 0.42), armMaterial, "ControlArm");
            arm.position.set(x, 0.37, sign * 0.48);
            corner.add(arm);
            group.add(corner);
        }
    }
    return group;
}

function buildEngine(): THREE.Group {
    const engine = named(new THREE.Group(), "ENGINE");
    engine.position.set(1.45, 0.62, 0);
    engine.add(mesh(new THREE.BoxGeometry(0.62, 0.38, 0.72), metal("#5b626b", 0.5, 0.7), "Block"));
    const cover = mesh(new THREE.BoxGeometry(0.5, 0.1, 0.6), metal("#2f3237", 0.45, 0.6), "Cover");
    cover.position.y = 0.24;
    engine.add(cover);
    for (let i = 0; i < 4; i++) {
        const intake = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.08, 12), metal("#9aa1a9", 0.3, 0.9), "Intake");
        intake.position.set(-0.12 + (i % 2) * 0.24, 0.32, -0.15 + Math.floor(i / 2) * 0.3);
        engine.add(intake);
    }
    const pulley = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 24), metal("#1c1e21", 0.6, 0.6), "Pulley");
    pulley.rotation.z = Math.PI / 2;
    pulley.position.set(0.34, -0.05, 0.18);
    engine.add(pulley);
    return engine;
}

function buildBattery(): THREE.Group {
    const battery = named(new THREE.Group(), "BATTERY");
    battery.position.set(1.55, 0.68, -0.58);
    battery.add(mesh(new THREE.BoxGeometry(0.28, 0.22, 0.2), matte("#1f2226", 0.6), "Case"));
    const plus = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 12), metal("#c4262e", 0.4, 0.4), "TerminalPlus");
    plus.position.set(0.08, 0.13, 0.04);
    battery.add(plus);
    const minus = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 12), metal("#111214", 0.4, 0.4), "TerminalMinus");
    minus.position.set(-0.08, 0.13, 0.04);
    battery.add(minus);
    return battery;
}

function buildExhaust(): THREE.Group {
    const exhaust = named(new THREE.Group(), "EXHAUST");
    const pipeMaterial = metal("#7d838a", 0.45, 0.85);
    const route = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.2, 0.45, 0.2),
        new THREE.Vector3(1.0, 0.29, 0.25),
        new THREE.Vector3(0.2, 0.26, 0.3),
        new THREE.Vector3(-1.0, 0.26, 0.32),
        new THREE.Vector3(-1.42, 0.31, 0.35),
    ]);
    exhaust.add(mesh(new THREE.TubeGeometry(route, 80, 0.03, 10, false), pipeMaterial, "Pipe"));
    const muffler = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.46, 24), pipeMaterial, "Muffler");
    muffler.rotation.z = Math.PI / 2;
    muffler.position.set(-1.65, 0.31, 0.35);
    exhaust.add(muffler);
    const tail = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.88, 0.31, 0.35),
        new THREE.Vector3(-2.1, 0.3, 0.42),
        new THREE.Vector3(-2.3, 0.3, 0.45),
    ]);
    exhaust.add(mesh(new THREE.TubeGeometry(tail, 30, 0.03, 10, false), pipeMaterial, "Tailpipe"));
    const tip = mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.1, 18), metal("#d5d9de", 0.2, 1), "Tip");
    tip.rotation.z = Math.PI / 2;
    tip.position.set(-2.32, 0.3, 0.45);
    exhaust.add(tip);
    return exhaust;
}

function buildLights(): THREE.Group {
    const lights = named(new THREE.Group(), "Lights");
    for (const sign of [1, -1]) {
        const head = mesh(
            new THREE.SphereGeometry(0.1, 24, 16),
            new THREE.MeshStandardMaterial({
                color: "#f3f5f8",
                emissive: "#fff3d6",
                emissiveIntensity: 0.5,
                metalness: 0.2,
                roughness: 0.15,
            }),
            `HEADLIGHTS_${sign > 0 ? "R" : "L"}`,
        );
        head.scale.set(0.4, 0.6, 1.5);
        head.position.set(2.28, 0.72, sign * 0.58);
        lights.add(head);

        const tail = mesh(
            new THREE.BoxGeometry(0.04, 0.09, 0.32),
            new THREE.MeshStandardMaterial({
                color: "#a3121a",
                emissive: "#ff2a2a",
                emissiveIntensity: 0.45,
                metalness: 0.1,
                roughness: 0.3,
            }),
            `TAILLIGHTS_${sign > 0 ? "R" : "L"}`,
        );
        tail.position.set(-2.32, 0.84, sign * 0.55);
        lights.add(tail);
    }
    return lights;
}

export function buildPlaceholderCar(): THREE.Group {
    const car = named(new THREE.Group(), "PlaceholderCar");
    car.add(buildBody());
    car.add(buildWindscreen());
    for (const [x, axle] of [
        [WHEEL_X, "FRONT"],
        [-WHEEL_X, "REAR"],
    ] as const) {
        car.add(buildWheel(x, WHEEL_Z, axle));
        car.add(buildWheel(x, -WHEEL_Z, axle));
    }
    car.add(buildSuspension());
    car.add(buildEngine());
    car.add(buildBattery());
    car.add(buildExhaust());
    car.add(buildLights());
    return car;
}

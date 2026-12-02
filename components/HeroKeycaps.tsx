"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

// Two 3D keycaps (⌘ J on Mac, Ctrl J elsewhere) that open the terminal.
// three.js is imported on mount, and the canvas only renders while something moves.

const PALETTE = {
	light: { cap: "#f2f2ee", legend: "#1a1a1a", shadow: "rgba(0,0,0,0.16)" },
	dark: { cap: "#151515", legend: "#f5f5f2", shadow: "rgba(0,0,0,0.6)" },
} as const;
// Dark plastic needs a stronger key light, a back light and a bit of sheen to read as 3D.
const LIGHTS = {
	light: { hemi: 1.6, sun: 1.4, rim: 0, rough: 0.75, glow: 0 },
	// glow keeps dark-mode legends bright instead of being shaded down with the cap.
	dark: { hemi: 0.35, sun: 1.7, rim: 1.3, rough: 0.7, glow: 0.55 },
} as const;
type Mode = keyof typeof PALETTE;

const PRESS_MS = 140;
const OPEN_DELAY_MS = 220;

export default function HeroKeycaps({
	isMac,
	onPress,
}: {
	isMac: boolean;
	onPress: () => void;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const { resolvedTheme } = useTheme();
	const mode: Mode = resolvedTheme === "light" ? "light" : "dark";
	const modeRef = useRef<Mode>(mode);
	const setThemeRef = useRef<((m: Mode) => void) | null>(null);
	const pressRef = useRef<(() => void) | null>(null);
	const onPressRef = useRef(onPress);
	onPressRef.current = onPress;
	const [fallback, setFallback] = useState(false);

	useEffect(() => {
		const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const probe = document.createElement("canvas");
		const hasGL = !!(probe.getContext("webgl2") || probe.getContext("webgl"));
		if (reduce || !hasGL) {
			setFallback(true);
			return;
		}

		let disposed = false;
		let cleanup = () => {};

		(async () => {
			const THREE = await import("three");
			await document.fonts.ready;
			const canvas = canvasRef.current;
			if (disposed || !canvas) return;

			const legendTexture = (text: string, w: number, d: number, size: number) => {
				const c = document.createElement("canvas");
				const px = 320;
				c.width = Math.round(w * px);
				c.height = Math.round(d * px);
				const g = c.getContext("2d")!;
				g.fillStyle = PALETTE[modeRef.current].legend;
				g.textAlign = "center";
				g.textBaseline = "middle";
				g.font = `500 ${Math.round(px * size)}px Ubuntu, system-ui, sans-serif`;
				g.fillText(text, c.width / 2, c.height / 2 + 2);
				const t = new THREE.CanvasTexture(c);
				t.colorSpace = THREE.SRGBColorSpace;
				t.anisotropy = 8;
				return t;
			};

			const shadowTexture = () => {
				const c = document.createElement("canvas");
				c.width = c.height = 128;
				const g = c.getContext("2d")!;
				const grd = g.createRadialGradient(64, 64, 6, 64, 64, 62);
				grd.addColorStop(0, PALETTE[modeRef.current].shadow);
				grd.addColorStop(1, "rgba(0,0,0,0)");
				g.fillStyle = grd;
				g.fillRect(0, 0, 128, 128);
				const t = new THREE.CanvasTexture(c);
				t.colorSpace = THREE.SRGBColorSpace;
				return t;
			};

			type Key = {
				group: InstanceType<typeof THREE.Group>;
				cap: InstanceType<typeof THREE.Group>;
				capMat: InstanceType<typeof THREE.MeshStandardMaterial>;
				legendMat: InstanceType<typeof THREE.MeshStandardMaterial>;
				shadowMat: InstanceType<typeof THREE.MeshBasicMaterial>;
				label: string;
				legendW: number;
				legendD: number;
				size: number;
				y: number;
				v: number;
				delay: number;
			};

			// Keycap loft: tapered sides, rounded top edge, then a concave dish.
			const makeKey = (wU: number, label: string, size: number): Key => {
				const H = 0.5, TAPER = 0.82, RR = 0.07, DISH = 0.08, N = 6, M = 96, ZSHIFT = -0.05;
				const W0 = wU / 2 - 0.03, D0 = 0.47;
				const sq = (c: number, e: number) => Math.sign(c) * Math.abs(c) ** e;
				const rings: { y: number; hw: number; hd: number; z: number }[] = [];
				const SIDE = 10, EDGE = 8, DISHR = 18;
				for (let i = 0; i <= SIDE; i++) {
					const y = (i / SIDE) * (H - RR);
					const k = 1 - (1 - TAPER) * (y / H);
					rings.push({ y, hw: W0 * k, hd: D0 * k, z: ZSHIFT * (y / H) });
				}
				const kTop = 1 - (1 - TAPER) * ((H - RR) / H);
				for (let i = 1; i <= EDGE; i++) {
					const th = (i / EDGE) * (Math.PI / 2);
					const inset = RR * (1 - Math.cos(th));
					rings.push({ y: H - RR + RR * Math.sin(th), hw: W0 * kTop - inset, hd: D0 * kTop - inset, z: ZSHIFT });
				}
				const rim = rings[rings.length - 1];
				for (let i = 1; i <= DISHR; i++) {
					const s = 1 - i / DISHR;
					rings.push({ y: H - DISH * (1 - s * s), hw: rim.hw * s, hd: rim.hd * s, z: ZSHIFT });
				}
				const verts: number[] = [];
				const idx: number[] = [];
				for (const r of rings)
					for (let j = 0; j < M; j++) {
						const a = (j / M) * Math.PI * 2;
						verts.push(r.hw * sq(Math.cos(a), 2 / N), r.y, r.z + r.hd * sq(Math.sin(a), 2 / N));
					}
				for (let i = 0; i < rings.length - 1; i++)
					for (let j = 0; j < M; j++) {
						const a1 = i * M + j, b1 = i * M + ((j + 1) % M), a2 = a1 + M, b2 = b1 + M;
						idx.push(a1, a2, b1, b1, a2, b2);
					}
				const geo = new THREE.BufferGeometry();
				geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
				geo.setIndex(idx);
				geo.computeVertexNormals();
				// The dish rings meet at one point; one straight-up normal there avoids a star artefact.
				const nrm = geo.attributes.normal;
				const centre = (rings.length - 1) * M;
				for (let j = 0; j < M; j++) nrm.setXYZ(centre + j, 0, 1, 0);

				const group = new THREE.Group();
				const cap = new THREE.Group();
				group.add(cap);
				const capMat = new THREE.MeshStandardMaterial({ color: PALETTE[modeRef.current].cap, roughness: LIGHTS[modeRef.current].rough, metalness: 0, side: THREE.DoubleSide });
				cap.add(new THREE.Mesh(geo, capMat));

				// Legend printed onto the dish, bent to the same curve.
				const dishY = (x: number, z: number) => {
					const s = ((Math.abs(x) / rim.hw) ** N + (Math.abs(z - ZSHIFT) / rim.hd) ** N) ** (1 / N);
					return s >= 1 ? H : H - DISH * (1 - s * s);
				};
				const legendW = rim.hw * 1.6, legendD = rim.hd * 1.6;
				const lg = new THREE.PlaneGeometry(legendW, legendD, 48, 48);
				lg.rotateX(-Math.PI / 2);
				lg.translate(0, 0, ZSHIFT);
				const lp = lg.attributes.position;
				for (let i = 0; i < lp.count; i++) lp.setY(i, dishY(lp.getX(i), lp.getZ(i)) + 0.003);
				lg.computeVertexNormals();
				const legendMat = new THREE.MeshStandardMaterial({
					map: legendTexture(label, legendW, legendD, size),
					emissive: 0xffffff,
					emissiveIntensity: LIGHTS[modeRef.current].glow,
					roughness: 0.8,
					transparent: true,
					depthWrite: false,
					polygonOffset: true,
					polygonOffsetFactor: -4,
				});
				cap.add(new THREE.Mesh(lg, legendMat));

				const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
				const shadow = new THREE.Mesh(new THREE.PlaneGeometry(wU + 0.9, 1.9), shadowMat);
				shadow.rotation.x = -Math.PI / 2;
				shadow.position.y = 0.001;
				group.add(shadow);

				return { group, cap, capMat, legendMat, shadowMat, label, legendW, legendD, size, y: 0, v: 0, delay: 0 };
			};

			const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
			renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
			renderer.outputColorSpace = THREE.SRGBColorSpace;
			const scene = new THREE.Scene();
			const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
			const dist = 3.9;
			camera.position.set(0, dist * 0.84, dist * 0.54); // steep view so the legends face the reader
			camera.lookAt(0, 0.2, 0);
			const L0 = LIGHTS[modeRef.current];
			const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, L0.hemi);
			scene.add(hemi);
			const sun = new THREE.DirectionalLight(0xffffff, L0.sun);
			sun.position.set(-2, 5, 3);
			scene.add(sun);
			const rim = new THREE.DirectionalLight(0xffffff, L0.rim);
			rim.position.set(1.5, 2.5, -4);
			scene.add(rim);

			const rig = new THREE.Group();
			scene.add(rig);
			const specs = isMac
				? [{ w: 1.25, label: "⌘", size: 0.48 }, { w: 1, label: "J", size: 0.5 }]
				: [{ w: 1.5, label: "Ctrl", size: 0.31 }, { w: 1, label: "J", size: 0.5 }];
			const gap = 0.14;
			const total = specs.reduce((s, k) => s + k.w, 0) + gap * (specs.length - 1);
			let x = -total / 2;
			const keys = specs.map((k, i) => {
				const key = makeKey(k.w, k.label, k.size);
				key.group.position.x = x + k.w / 2;
				key.delay = i * 40;
				x += k.w + gap;
				rig.add(key.group);
				return key;
			});

			const tilt = { x: 0, y: 0 }, tiltT = { x: 0, y: 0 };
			let hover = false;
			let pressStart = 0;
			let raf = 0;
			let last = performance.now();

			const tick = (now: number) => {
				const dt = Math.min((now - last) / 1000, 1 / 30);
				last = now;
				let moving = false;
				tilt.x += (tiltT.x - tilt.x) * Math.min(1, dt * 8);
				tilt.y += (tiltT.y - tilt.y) * Math.min(1, dt * 8);
				rig.rotation.set(tilt.x, tilt.y, 0);
				if (Math.abs(tiltT.x - tilt.x) + Math.abs(tiltT.y - tilt.y) > 1e-4) moving = true;
				for (const k of keys) {
					const t = now - pressStart - k.delay;
					const pressed = pressStart > 0 && t > 0 && t < PRESS_MS;
					const target = pressed ? -0.16 : hover ? 0.05 : 0;
					const a = (target - k.y) * 520 - k.v * 26;
					k.v += a * dt;
					k.y += k.v * dt;
					k.cap.position.y = k.y;
					k.shadowMat.opacity = 1 - Math.max(0, k.y) * 3;
					if (Math.abs(target - k.y) > 1e-4 || Math.abs(k.v) > 1e-4 || pressed) moving = true;
				}
				renderer.render(scene, camera);
				raf = moving ? requestAnimationFrame(tick) : 0;
			};
			const kick = () => {
				if (!raf) {
					last = performance.now();
					raf = requestAnimationFrame(tick);
				}
			};

			const resize = () => {
				const w = canvas.clientWidth, h = canvas.clientHeight;
				renderer.setSize(w, h, false);
				camera.aspect = w / h;
				camera.updateProjectionMatrix();
				kick();
			};
			const ro = new ResizeObserver(resize);
			ro.observe(canvas);
			resize();

			const onMove = (e: PointerEvent) => {
				const r = canvas.getBoundingClientRect();
				tiltT.y = ((e.clientX - r.left) / r.width - 0.5) * 0.35;
				tiltT.x = ((e.clientY - r.top) / r.height - 0.5) * 0.18;
				hover = true;
				kick();
			};
			const onLeave = () => {
				hover = false;
				tiltT.x = tiltT.y = 0;
				kick();
			};
			canvas.addEventListener("pointermove", onMove);
			canvas.addEventListener("pointerleave", onLeave);

			pressRef.current = () => {
				pressStart = performance.now();
				kick();
			};

			setThemeRef.current = (m: Mode) => {
				modeRef.current = m;
				hemi.intensity = LIGHTS[m].hemi;
				sun.intensity = LIGHTS[m].sun;
				rim.intensity = LIGHTS[m].rim;
				for (const k of keys) {
					k.capMat.roughness = LIGHTS[m].rough;
					k.legendMat.emissiveIntensity = LIGHTS[m].glow;
					k.capMat.color.set(PALETTE[m].cap);
					k.legendMat.map?.dispose();
					k.legendMat.map = legendTexture(k.label, k.legendW, k.legendD, k.size);
					k.legendMat.needsUpdate = true;
					k.shadowMat.map?.dispose();
					k.shadowMat.map = shadowTexture();
					k.shadowMat.needsUpdate = true;
				}
				kick();
			};

			cleanup = () => {
				cancelAnimationFrame(raf);
				ro.disconnect();
				canvas.removeEventListener("pointermove", onMove);
				canvas.removeEventListener("pointerleave", onLeave);
				pressRef.current = null;
				setThemeRef.current = null;
				scene.traverse((o) => {
					const mesh = o as InstanceType<typeof THREE.Mesh>;
					if (mesh.geometry) mesh.geometry.dispose();
					const mat = mesh.material as InstanceType<typeof THREE.MeshStandardMaterial> | undefined;
					if (mat) {
						mat.map?.dispose();
						mat.dispose();
					}
				});
				renderer.dispose();
			};
		})();

		return () => {
			disposed = true;
			cleanup();
		};
	}, [isMac]);

	// Follow the site theme.
	useEffect(() => {
		modeRef.current = mode;
		setThemeRef.current?.(mode);
	}, [mode]);

	// The real shortcut presses the keys too (Hero opens the terminal).
	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") pressRef.current?.();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	const handleClick = () => {
		pressRef.current?.();
		window.setTimeout(() => onPressRef.current(), fallback ? 0 : OPEN_DELAY_MS);
	};

	const label = `Open interactive terminal (${isMac ? "Command" : "Control"} J)`;

	if (fallback) {
		return (
			<button
				type="button"
				onClick={handleClick}
				aria-label={label}
				className="flex cursor-pointer items-center gap-1.5 text-fg-muted transition-colors hover:text-fg"
			>
				<kbd className="rounded-md border border-line border-b-2 px-2 py-0.5 font-mono text-[13px]">
					{isMac ? "⌘" : "Ctrl"}
				</kbd>
				<kbd className="rounded-md border border-line border-b-2 px-2 py-0.5 font-mono text-[13px]">
					J
				</kbd>
			</button>
		);
	}

	return (
		<button
			type="button"
			onClick={handleClick}
			aria-label={label}
			className="block h-[54px] w-[100px] cursor-pointer rounded-lg"
		>
			<canvas ref={canvasRef} className="block h-full w-full" aria-hidden />
		</button>
	);
}

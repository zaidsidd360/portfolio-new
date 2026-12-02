"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PRODUCTS } from "@/lib/products";

gsap.registerPlugin(ScrollTrigger);

export default function Building() {
	const ref = useRef<HTMLElement>(null);

	useEffect(() => {
		const ctx = gsap.context(() => {
			gsap.from(".build-reveal", {
				opacity: 0,
				y: 20,
				duration: 0.7,
				stagger: 0.09,
				ease: "power2.out",
				scrollTrigger: {
					trigger: ref.current,
					start: "top 80%",
					once: true,
				},
			});
		}, ref);
		return () => ctx.revert();
	}, []);

	return (
		<section id="building" ref={ref} className="py-12 md:py-16">
			<div className="container">
				<div className="divider mb-16" />

				<div className="flex flex-col gap-10">
					<h2 className="build-reveal section-title">
						What I&apos;m building.
					</h2>

					<div className="space-y-12">
						{PRODUCTS.map((p) => (
							<div key={p.name} className="build-reveal">
								<div className="mb-2 flex items-baseline justify-between gap-4">
									<h3
										style={{
											fontSize: "clamp(18px,2.5vw,22px)",
											fontWeight: 700,
											letterSpacing: "-0.01em",
											color: "var(--fg)",
										}}
									>
										<a
											href={p.url}
											target="_blank"
											rel="noopener noreferrer"
											className="transition-opacity hover:opacity-70"
										>
											{p.name}
										</a>
									</h3>
									<span className="label shrink-0">
										{p.status}
									</span>
								</div>
								<p
									style={{
										fontSize: "14px",
										fontWeight: 300,
										lineHeight: "1.7",
										color: "var(--fg-muted)",
										marginBottom: "12px",
									}}
								>
									{p.summary}
								</p>
								<div className="flex flex-wrap items-center gap-2">
									{p.tags.map((t) => (
										<span key={t} className="tag">
											{t}
										</span>
									))}
									<span style={{ flex: 1 }} />
									<a
										href={p.url}
										target="_blank"
										rel="noopener noreferrer"
										className="link"
										style={{ fontSize: "12px" }}
									>
										{p.urlLabel} ↗
									</a>
								</div>
							</div>
						))}
					</div>
				</div>
			</div>
		</section>
	);
}

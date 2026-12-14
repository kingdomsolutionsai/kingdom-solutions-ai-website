import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import posterUrl from "../download.jpg";

const media = import.meta.glob("../fast-track-promo optimized for website.mp4", { eager: true, query: "?url", import: "default" });
const videoUrl = media["../fast-track-promo optimized for website.mp4"] as string | undefined;
export const FAST_TRACK_CALL = "https://calendly.com/tabitha-kingdomsolutionsai/business-fast-track-strategy-call";

export function FastTrackPromo() {
  const playerRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    player.muted = true;
    let started = false;
    let resume = false;
    let visible = false;
    const syncPlayback = () => {
      if (!visible || document.hidden) {
        if (!player.paused && !player.ended) {
          resume = true;
          player.pause();
        }
        return;
      }
      if (player.ended) {
        resume = false;
        return;
      }
      if (!started || resume) {
        started = true;
        resume = false;
        if (player.paused) void player.play().catch(() => {});
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.5;
      syncPlayback();
    }, { threshold: [0, 0.5] });
    const notePlay = () => { started = true; resume = false; };
    player.addEventListener("play", notePlay);
    document.addEventListener("visibilitychange", syncPlayback);
    observer.observe(player);
    return () => {
      observer.disconnect();
      player.removeEventListener("play", notePlay);
      document.removeEventListener("visibilitychange", syncPlayback);
      player.pause();
    };
  }, []);

  const enableSound = () => {
    const player = playerRef.current;
    if (!player) return;
    player.muted = false;
    setMuted(false);
    if (player.ended) player.currentTime = 0;
    void player.play().catch(() => {});
  };

  if (!videoUrl) return null;
  return (
    <section aria-labelledby="fast-track-promo-title" className="bg-cream py-14 lg:py-20">
      <div className="max-w-4xl mx-auto px-6 text-center">
        <p className="editorial-label mb-4">A personal invitation from Tabitha</p>
        <h2 id="fast-track-promo-title" className="font-display text-3xl sm:text-4xl text-charcoal mb-5">You don't have to build it alone.</h2>
        <div className="relative">
          <video ref={playerRef} className="block w-full aspect-video bg-black border border-gold/40" controls muted={muted} playsInline preload="metadata" poster={posterUrl} onVolumeChange={event => setMuted(event.currentTarget.muted)} aria-label="Tabitha Rector introduces the 30-Day Business Fast Track" src={videoUrl}>
            Your browser does not support this video.
          </video>
          {muted && (
            <button type="button" onClick={enableSound} className="absolute top-3 right-3 sm:top-5 sm:right-5 bg-[#c5a044] text-[#1a1a1a] px-4 py-2.5 font-body text-sm font-semibold shadow-md border border-white/50 hover:bg-[#d6b75d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
              🔊 Tap for Sound
            </button>
          )}
        </div>
        <a href={FAST_TRACK_CALL} className="inline-flex mt-7 bg-charcoal text-cream-dark px-7 py-4 font-body text-sm font-medium">Book Your Fast Track Strategy Call</a>
      </div>
    </section>
  );
}

const questions = [
  ["Direction", "I know who I want to serve."],
  ["Offer", "I can clearly explain what I sell and why it matters."],
  ["Audience", "I know how to reach and start conversations with potential clients."],
  ["Structure", "I have a realistic plan and time to implement it."],
] as const;
const initial = [0, 0, 0, 0];
const labels = ["Not yet", "Getting started", "Somewhat clear", "Mostly clear", "Confident"];

export function BusinessReadinessCheck() {
  const [values, setValues] = useState(initial);
  return (
    <section id="readiness-check" aria-labelledby="readiness-title" className="bg-cream-dark/40 py-16 lg:py-24 scroll-mt-32">
      <div className="max-w-3xl mx-auto px-6">
        <p className="editorial-label mb-4">A moment of reflection</p>
        <h2 id="readiness-title" className="font-display text-3xl sm:text-4xl text-charcoal mb-4">How ready do you feel to build your business?</h2>
        <p className="font-body text-charcoal-light mb-8">Move each slider to reflect where you are today. No sign-up, no score, and no answers are saved or submitted. This is simply a starting point for your own reflection.</p>
        <div className="space-y-7">
          {questions.map(([name, question], i) => (
            <div key={name} className="border-b border-gold/20 pb-5">
              <label htmlFor={"readiness-" + i} className="block font-body font-semibold text-charcoal mb-2">{name}: {question}</label>
              <input id={"readiness-" + i} type="range" min="0" max="4" step="1" value={values[i]} aria-valuetext={labels[values[i]]} onChange={e => setValues(previous => previous.map((v, j) => j === i ? Number(e.target.value) : v))} className="w-full accent-[#c5a044]" />
              <div className="flex justify-between text-xs text-charcoal-light font-body"><span>Not yet</span><output htmlFor={"readiness-" + i}>{labels[values[i]]}</output><span>Confident</span></div>
            </div>
          ))}
        </div>
        <p className="font-body text-charcoal-light mt-6">Notice where you feel least certain. You don't need all four areas settled to take your next step.</p>
        <div className="flex flex-wrap gap-4 items-center mt-6">
          <Link href="/business-fast-track" className="bg-charcoal text-cream-dark px-6 py-3 font-body text-sm">Explore the Fast Track</Link>
          <button type="button" onClick={() => setValues([...initial])} className="font-body text-sm underline text-charcoal">Reset sliders</button>
        </div>
      </div>
    </section>
  );
}

import { useState } from "react";
import { motion } from "motion/react";
import { Check, Lock } from "lucide-react";
import { TASTE_GENRES, TASTE_MOODS, TASTE_PACES } from "./recommendations";
import type { TasteProfile } from "./types";

/** Three-question local taste seed. Answers are stored only inside the
 *  reader's library; matching is computed on-device, forever. Skippable. */
export function TasteSetup({ onDone, onSkip }: { onDone: (t: TasteProfile) => void; onSkip: () => void }) {
  const [genres, setGenres] = useState<string[]>([]);
  const [pace, setPace] = useState<TasteProfile["pace"]>("mixed");
  const [mood, setMood] = useState<TasteProfile["mood"]>("knowledge");
  const [authors, setAuthors] = useState("");
  const [avoid, setAvoid] = useState("");
  const toggle = (g: string) => setGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g].slice(0, 6)));
  const finish = () =>
    onDone({
      genres,
      pace,
      mood,
      authors: authors.split(",").map((a) => a.trim()).filter(Boolean).slice(0, 8),
      avoid: avoid.split(",").map((a) => a.trim()).filter(Boolean).slice(0, 8),
      completedAt: Date.now(),
    });
  return (
    <div className="taste-setup">
      <p className="clean-eyebrow">Make it yours</p>
      <h2>What do you love reading?</h2>
      <p className="taste-note"><Lock size={13} /> Three quick questions. Your answers stay on this device — the shop verdicts get smarter, nothing is ever sent anywhere.</p>

      <fieldset className="taste-q">
        <legend>Genres you reach for <small>pick up to 6</small></legend>
        <div className="taste-chips">
          {TASTE_GENRES.map((g) => (
            <button key={g} type="button" aria-pressed={genres.includes(g)} className={"chip" + (genres.includes(g) ? " on" : "")} onClick={() => toggle(g)}>
              {g}{genres.includes(g) && <Check size={13} />}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="taste-q">
        <legend>Reading pace</legend>
        <div className="taste-cards" role="radiogroup" aria-label="Reading pace">
          {TASTE_PACES.map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={pace === v} className={"taste-card" + (pace === v ? " on" : "")} onClick={() => setPace(v as TasteProfile["pace"])}>{label}</button>
          ))}
        </div>
      </fieldset>

      <fieldset className="taste-q">
        <legend>What are you in the mood for?</legend>
        <div className="taste-cards wrap" role="radiogroup" aria-label="Reading mood">
          {TASTE_MOODS.map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={mood === v} className={"taste-card" + (mood === v ? " on" : "")} onClick={() => setMood(v as TasteProfile["mood"])}>{label}</button>
          ))}
        </div>
      </fieldset>

      <label className="taste-text">Authors you never skip <small>comma separated, optional</small>
        <input value={authors} maxLength={300} onChange={(e) => setAuthors(e.target.value)} placeholder="Le Guin, Murakami, Austen…"/>
      </label>
      <label className="taste-text">Anything you avoid? <small>optional</small>
        <input value={avoid} maxLength={300} onChange={(e) => setAvoid(e.target.value)} placeholder="Horror, romance…"/>
      </label>

      <div className="clean-ctas">
        <motion.button className="primary advance clean-cta" whileTap={{ scale: 0.98 }} onClick={finish}>
          {genres.length || authors.trim() ? "Tune my shelf" : "Continue"}
        </motion.button>
        <button className="text-button" onClick={onSkip}>Skip — decide later in Account</button>
      </div>
    </div>
  );
}

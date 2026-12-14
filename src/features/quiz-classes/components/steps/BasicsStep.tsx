"use client";

import { Field, TextArea, TextInput, Toggle, surface } from "../ui";
import { ImagePicker } from "../ImagePicker";
import { PosterPicker } from "../PosterPicker";
import type { StepProps } from "./types";

/** Adds https:// when someone types a bare address ("acme.com"). */
const withScheme = (value: string) => {
  const v = value.trim();
  if (!v) return null;
  return /^https?:\/\//i.test(v) ? v.replace(/^http:\/\//i, "https://") : `https://${v}`;
};

export function BasicsStep({ draft, change, errors, quiz }: StepProps) {
  const sponsor = draft.sponsor;
  return (
    <div className="space-y-6">
      <section className={`${surface} space-y-5 p-5`}>
        <Field label="Title" htmlFor="qc-title" error={errors.title} hint="What contestants will see first.">
          <TextInput
            id="qc-title"
            value={draft.title}
            onChange={(title) => change({ title })}
            maxLength={120}
            placeholder="e.g. Friday Night Science Showdown"
            invalid={Boolean(errors.title)}
          />
        </Field>
        <Field label="About this quiz" htmlFor="qc-description" optional error={errors.description}>
          <TextArea
            id="qc-description"
            value={draft.description}
            onChange={(description) => change({ description })}
            maxLength={2000}
            placeholder="What it covers, who it’s for, anything contestants should know."
          />
        </Field>
        <Field label="Cover picture" optional error={errors.coverUrl} hint="A wide picture works best (16:9).">
          <ImagePicker label="Cover picture" value={draft.coverUrl} onChange={(coverUrl) => change({ coverUrl })} />
        </Field>
      </section>

      <section className={`${surface} space-y-3 p-5`} aria-labelledby="qc-card-style">
        <div>
          <h2 id="qc-card-style" className="text-[15px] font-semibold text-white">
            Card style
          </h2>
          <p className="text-sm text-white/55">How your quiz looks on the quiz classes page.</p>
        </div>
        <PosterPicker draft={draft} quiz={quiz} change={change} />
      </section>

      <section className={`${surface} space-y-4 p-5`}>
        <Toggle
          label="Sponsored"
          hint="Show a sponsor’s name and logo on the quiz."
          checked={Boolean(sponsor)}
          onChange={(on) => change({ sponsor: on ? { name: "", logoUrl: null, url: null } : null })}
        />
        {sponsor ? (
          <div className="space-y-5 border-t border-white/[0.06] pt-4">
            <Field label="Sponsor name" htmlFor="qc-sponsor" error={errors["sponsor.name"]}>
              <TextInput
                id="qc-sponsor"
                value={sponsor.name}
                maxLength={80}
                onChange={(name) => change({ sponsor: { ...sponsor, name } })}
                placeholder="e.g. Acme Books"
              />
            </Field>
            <Field label="Sponsor logo" optional error={errors["sponsor.logoUrl"]}>
              <ImagePicker shape="square" label="Sponsor logo" value={sponsor.logoUrl} onChange={(logoUrl) => change({ sponsor: { ...sponsor, logoUrl } })} />
            </Field>
            <Field label="Sponsor website" htmlFor="qc-sponsor-url" optional error={errors["sponsor.url"]}>
              <TextInput
                id="qc-sponsor-url"
                type="url"
                inputMode="url"
                autoCapitalize="none"
                value={sponsor.url ?? ""}
                onChange={(url) => change({ sponsor: { ...sponsor, url: url || null } })}
                onBlur={() => change({ sponsor: { ...sponsor, url: withScheme(sponsor.url ?? "") } })}
                placeholder="acme.com"
              />
            </Field>
          </div>
        ) : null}
      </section>
    </div>
  );
}

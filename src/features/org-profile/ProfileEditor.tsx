import { useState } from "react";
import { SCORING_FACTORS, SIGNAL_DETECTORS, blankOffering, type OrganizationProfile } from "@shared/profile";
import { Badge, controlClass } from "@/components/ui";

function Lines({ label, value, onChange, disabled }: { label: string; value: string[]; onChange: (next: string[]) => void; disabled?: boolean }) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted">{label}</span>
      <textarea
        className={controlClass}
        rows={3}
        disabled={disabled}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => onChange(text.split("\n").map((line) => line.trim()).filter(Boolean))}
      />
    </label>
  );
}

function originBadge(origin: string, userConfirmed: boolean) {
  if (origin === "ai" && !userConfirmed) return <Badge tone="ai">AI-generated</Badge>;
  if (origin === "template") return <Badge>{userConfirmed ? "Template accepted" : "Starter template"}</Badge>;
  if (userConfirmed) return <Badge tone="ok">Edited</Badge>;
  return null;
}

export function ProfileEditor({
  profile,
  disabled,
  onChange,
}: {
  profile: OrganizationProfile;
  disabled?: boolean;
  onChange: (profile: OrganizationProfile) => void;
}) {
  const weight = profile.scoring.factors.reduce((sum, factor) => sum + factor.weight, 0);
  return (
    <div className="grid gap-8">
      <section className="grid gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Business</h2>
          {originBadge(profile.businessSummary.origin, profile.businessSummary.userConfirmed)}
        </div>
        <label className="grid gap-1 text-sm">
          <span>Summary</span>
          <textarea className={controlClass} rows={4} disabled={disabled} value={profile.businessSummary.value} onChange={(event) => onChange({ ...profile, businessSummary: { ...profile.businessSummary, value: event.target.value } })} />
        </label>
        {profile.businessSummary.evidence ? <Evidence evidence={profile.businessSummary.evidence} urls={profile.businessSummary.sourceUrls} confidence={profile.businessSummary.confidence} /> : null}
        <label className="grid gap-1 text-sm">
          <span>Industry</span>
          <input className={controlClass} disabled={disabled} value={profile.industry.value} onChange={(event) => onChange({ ...profile, industry: { ...profile.industry, value: event.target.value } })} />
        </label>
        <label className="grid gap-1 text-sm">
          <span>Business model</span>
          <select className={controlClass} disabled={disabled} value={profile.businessModel.value} onChange={(event) => onChange({ ...profile, businessModel: { ...profile.businessModel, value: event.target.value as OrganizationProfile["businessModel"]["value"] } })}>
            <option value="">Select</option>
            <option>B2B</option>
            <option>B2C</option>
            <option>B2B2C</option>
            <option>marketplace</option>
            <option>other</option>
          </select>
        </label>
        {profile.businessModel.value === "B2C" || profile.businessModel.value === "B2B2C" ? (
          <p className="text-sm text-warning">This organisation sells to consumers. Version 1 does not run outreach to individuals.</p>
        ) : null}
        <label className="grid gap-1 text-sm">
          <span>Value proposition</span>
          <textarea className={controlClass} rows={3} disabled={disabled} value={profile.valueProposition.value} onChange={(event) => onChange({ ...profile, valueProposition: { ...profile.valueProposition, value: event.target.value } })} />
        </label>
        <label className="grid gap-1 text-sm">
          <span>Competitive positioning</span>
          <textarea className={controlClass} rows={3} disabled={disabled} value={profile.competitivePositioning.value} onChange={(event) => onChange({ ...profile, competitivePositioning: { ...profile.competitivePositioning, value: event.target.value } })} />
        </label>
      </section>

      <section className="grid gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Offerings</h2>
          <button type="button" className="text-sm text-accent" disabled={disabled} onClick={() => onChange({ ...profile, offerings: [...profile.offerings, { ...profile.businessSummary, value: blankOffering(), origin: "user", userConfirmed: false, evidence: "", sourceUrls: [] }] })}>
            Add offering
          </button>
        </div>
        {profile.offerings.length === 0 ? <p className="text-sm text-muted">No offerings yet.</p> : null}
        {profile.offerings.map((offering, index) => (
          <div key={index} className="grid gap-2 border border-line p-3">
            <div className="flex items-center justify-between">{originBadge(offering.origin, offering.userConfirmed)}<button type="button" className="text-xs text-muted" disabled={disabled} onClick={() => onChange({ ...profile, offerings: profile.offerings.filter((_, item) => item !== index) })}>Remove</button></div>
            <input className={controlClass} disabled={disabled} placeholder="Name" value={offering.value.name} onChange={(event) => updateOffering(profile, index, { name: event.target.value }, onChange)} />
            <textarea className={controlClass} disabled={disabled} rows={2} placeholder="Description" value={offering.value.description} onChange={(event) => updateOffering(profile, index, { description: event.target.value }, onChange)} />
            <textarea className={controlClass} disabled={disabled} rows={2} placeholder="Problems it solves" value={offering.value.problemsSolved} onChange={(event) => updateOffering(profile, index, { problemsSolved: event.target.value }, onChange)} />
            <input className={controlClass} disabled={disabled} placeholder="Typical buyer role" value={offering.value.typicalBuyerRole} onChange={(event) => updateOffering(profile, index, { typicalBuyerRole: event.target.value }, onChange)} />
            <div className="grid grid-cols-3 gap-2">
              <input className={controlClass} disabled={disabled} placeholder="Min deal size" value={offering.value.dealSizeMin ?? ""} onChange={(event) => updateOffering(profile, index, { dealSizeMin: event.target.value === "" ? null : Number(event.target.value) }, onChange)} />
              <input className={controlClass} disabled={disabled} placeholder="Max deal size" value={offering.value.dealSizeMax ?? ""} onChange={(event) => updateOffering(profile, index, { dealSizeMax: event.target.value === "" ? null : Number(event.target.value) }, onChange)} />
              <input className={controlClass} disabled={disabled} placeholder="Currency" value={offering.value.currency} onChange={(event) => updateOffering(profile, index, { currency: event.target.value }, onChange)} />
            </div>
            {offering.evidence ? <Evidence evidence={offering.evidence} urls={offering.sourceUrls} confidence={offering.confidence} /> : null}
          </div>
        ))}
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <h2 className="text-sm font-semibold md:col-span-2">Ideal customer</h2>
        <Lines label="Industries" disabled={disabled} value={profile.icp.value.industries} onChange={(industries) => onChange({ ...profile, icp: { ...profile.icp, value: { ...profile.icp.value, industries } } })} />
        <Lines label="Company sizes" disabled={disabled} value={profile.icp.value.companySizes} onChange={(companySizes) => onChange({ ...profile, icp: { ...profile.icp, value: { ...profile.icp.value, companySizes } } })} />
        <Lines label="Geographies" disabled={disabled} value={profile.icp.value.geographies} onChange={(geographies) => onChange({ ...profile, icp: { ...profile.icp, value: { ...profile.icp.value, geographies } } })} />
        <Lines label="Buyer roles" disabled={disabled} value={profile.icp.value.buyerRoles} onChange={(buyerRoles) => onChange({ ...profile, icp: { ...profile.icp, value: { ...profile.icp.value, buyerRoles } } })} />
        <Lines label="Pain points" disabled={disabled} value={profile.icp.value.painPoints} onChange={(painPoints) => onChange({ ...profile, icp: { ...profile.icp, value: { ...profile.icp.value, painPoints } } })} />
        {profile.icp.evidence ? <Evidence evidence={profile.icp.evidence} urls={profile.icp.sourceUrls} confidence={profile.icp.confidence} /> : null}
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <h2 className="text-sm font-semibold md:col-span-3">Exclusions</h2>
        <Lines label="Industries" disabled={disabled} value={profile.exclusions.value.industries} onChange={(industries) => onChange({ ...profile, exclusions: { ...profile.exclusions, value: { ...profile.exclusions.value, industries } } })} />
        <Lines label="Regions" disabled={disabled} value={profile.exclusions.value.regions} onChange={(regions) => onChange({ ...profile, exclusions: { ...profile.exclusions, value: { ...profile.exclusions.value, regions } } })} />
        <Lines label="Company types" disabled={disabled} value={profile.exclusions.value.companyTypes} onChange={(companyTypes) => onChange({ ...profile, exclusions: { ...profile.exclusions, value: { ...profile.exclusions.value, companyTypes } } })} />
      </section>

      <section className="grid gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Signal detectors</h2>
          {originBadge(profile.scoring.origin, profile.signalConfig.userConfirmed)}
        </div>
        <p className="text-sm text-muted">Suggestions stay off until you enable them. No detector runs in this release.</p>
        {SIGNAL_DETECTORS.map((detector) => {
          const state = profile.signalConfig.detectors.find((item) => item.id === detector.id);
          return (
            <label key={detector.id} className="grid grid-cols-[auto_1fr] gap-3 border border-line p-3 text-sm">
              <input
                type="checkbox"
                disabled={disabled}
                checked={state?.enabled ?? false}
                onChange={(event) =>
                  onChange({
                    ...profile,
                    signalConfig: {
                      ...profile.signalConfig,
                      detectors: profile.signalConfig.detectors.map((item) => (item.id === detector.id ? { ...item, enabled: event.target.checked } : item)),
                    },
                  })
                }
              />
              <span>
                <span className="font-medium">{detector.name}</span>
                {state?.suggested ? <Badge tone="ai">Suggested</Badge> : null}
                <span className="mt-1 block text-muted">{detector.description}</span>
              </span>
            </label>
          );
        })}
      </section>

      <section className="grid gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Scoring weights</h2>
          {originBadge(profile.scoring.origin, profile.scoring.userConfirmed)}
        </div>
        <p className="text-sm text-muted">Weights must sum to 100. Purchasing capacity is an estimate, not verified financial information. The starter template is for a services business and is not a claim about this organisation.</p>
        {SCORING_FACTORS.map((factor) => {
          const current = profile.scoring.factors.find((item) => item.id === factor.id);
          return (
            <label key={factor.id} className="grid grid-cols-[1fr_5rem] items-center gap-3 text-sm">
              <span>{factor.label}</span>
              <input
                className={controlClass}
                type="number"
                min={0}
                max={100}
                disabled={disabled}
                value={current?.weight ?? 0}
                onChange={(event) =>
                  onChange({
                    ...profile,
                    scoring: {
                      ...profile.scoring,
                      factors: profile.scoring.factors.map((item) => (item.id === factor.id ? { ...item, weight: Number(event.target.value) } : item)),
                    },
                  })
                }
              />
            </label>
          );
        })}
        <p className={weight === 100 ? "text-sm text-success" : "text-sm text-danger"}>Sum {weight}</p>
      </section>

      <section className="grid gap-3">
        <h2 className="text-sm font-semibold">Outreach identity</h2>
        <p className="text-sm text-muted">No email is sent from this screen.</p>
        <input className={controlClass} disabled={disabled} placeholder="Sender name" value={profile.outreach.senderName} onChange={(event) => onChange({ ...profile, outreach: { ...profile.outreach, senderName: event.target.value } })} />
        <input className={controlClass} disabled={disabled} placeholder="Sender title" value={profile.outreach.senderTitle} onChange={(event) => onChange({ ...profile, outreach: { ...profile.outreach, senderTitle: event.target.value } })} />
        <select className={controlClass} disabled={disabled} value={profile.outreach.tone} onChange={(event) => onChange({ ...profile, outreach: { ...profile.outreach, tone: event.target.value as OrganizationProfile["outreach"]["tone"] } })}>
          <option value="professional">Professional</option>
          <option value="conversational">Conversational</option>
          <option value="consultative">Consultative</option>
          <option value="concise">Concise</option>
        </select>
        <Lines label="Claims you may make" disabled={disabled} value={profile.outreach.permittedClaims} onChange={(permittedClaims) => onChange({ ...profile, outreach: { ...profile.outreach, permittedClaims } })} />
        <Lines label="Claims you may not make" disabled={disabled} value={profile.outreach.forbiddenClaims} onChange={(forbiddenClaims) => onChange({ ...profile, outreach: { ...profile.outreach, forbiddenClaims } })} />
      </section>
    </div>
  );
}

function updateOffering(profile: OrganizationProfile, index: number, patch: Partial<OrganizationProfile["offerings"][number]["value"]>, onChange: (profile: OrganizationProfile) => void) {
  onChange({
    ...profile,
    offerings: profile.offerings.map((offering, item) => (item === index ? { ...offering, value: { ...offering.value, ...patch } } : offering)),
  });
}

function Evidence({ evidence, urls, confidence }: { evidence: string; urls: string[]; confidence: string }) {
  return (
    <div className="border border-line bg-bg-secondary p-3 text-sm">
      <p className="text-muted">Evidence, confidence {confidence}</p>
      <p className="mt-1">{evidence}</p>
      {urls.map((url) => (
        <a key={url} className="mt-1 block text-accent" href={url} target="_blank" rel="noreferrer">
          {url}
        </a>
      ))}
    </div>
  );
}

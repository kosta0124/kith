'use client'
import React from 'react'
import { AGE_OPTIONS, type Group } from './api'

export type Profile = { name: string; role: string; expecting: boolean; kidsAges: number[]; interests: number[] }
const ROLES = [['parent', 'Parent'], ['expert', 'Expert'], ['educator', 'Educator'], ['contributor', 'Contributor']]
const title = (s: string) => s.charAt(0) + s.slice(1).toLowerCase()

/** The profile part shared by the sign-up form and the account page. */
export default function ProfileFields({ value, onChange, groups }: { value: Profile; onChange: (p: Profile) => void; groups: Group[] }) {
  const set = (patch: Partial<Profile>) => onChange({ ...value, ...patch })
  const toggle = (id: number) => set({ interests: value.interests.includes(id) ? value.interests.filter((x) => x !== id) : [...value.interests, id] })
  const setCount = (n: number) => set({ kidsAges: Array.from({ length: n }, (_, i) => value.kidsAges[i] ?? 0) })
  return (
    <>
      <label>Your name<input type="text" required maxLength={100} autoComplete="name" value={value.name} onChange={(e) => set({ name: e.target.value })} /></label>
      <fieldset>
        <legend>I am a</legend>
        <div className="choices">{ROLES.map(([v, l]) => (<label key={v} className="choice"><input type="radio" name="role" value={v} checked={value.role === v} onChange={() => set({ role: v })} /> {l}</label>))}</div>
      </fieldset>
      {value.role === 'parent' && (
        <fieldset>
          <legend>Your children</legend>
          <label className="choice"><input type="checkbox" checked={value.expecting} onChange={(e) => set({ expecting: e.target.checked })} /> We are expecting a baby</label>
          <label>How many children do you have?
            <select value={value.kidsAges.length} onChange={(e) => setCount(Number(e.target.value))}>{Array.from({ length: 9 }, (_, i) => <option key={i} value={i}>{i === 8 ? '8 or more' : i}</option>)}</select>
          </label>
          {value.kidsAges.length > 0 && (
            <div className="ages">
              {value.kidsAges.map((a, i) => (
                <label key={i}>Age of child {i + 1}
                  <select value={a} onChange={(e) => set({ kidsAges: value.kidsAges.map((x, j) => (j === i ? Number(e.target.value) : x)) })}>{AGE_OPTIONS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}</select>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}
      <fieldset>
        <legend>Topics you are interested in <span className="hint">(optional, pick any)</span></legend>
        <div className="interest-groups">
          {groups.map((g) => (
            <details key={g.id} open={value.interests.includes(g.id) || g.topics.some((t) => value.interests.includes(t.id))}>
              <summary><label className="choice" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={value.interests.includes(g.id)} onChange={() => toggle(g.id)} /> {title(g.name)}</label><span className="more">topics</span></summary>
              <div className="choices">{g.topics.map((t) => (<label key={t.id} className="choice"><input type="checkbox" checked={value.interests.includes(t.id)} onChange={() => toggle(t.id)} /> {t.name}</label>))}</div>
            </details>
          ))}
        </div>
      </fieldset>
    </>
  )
}

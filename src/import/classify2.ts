/* Second pass: posts still in the generic "all-parents" group are filed under a broad topic by title keywords.
   Usage: KITH_IMPORT=1 npx payload run src/import/classify2.ts -- [--dry] */
import { getPayload } from 'payload'
import config from '../payload.config'

const dry = process.argv.includes('--dry')
const payload = await getPayload({ config })
const pg = (payload.db as any).pool
// first matching rule wins; titles are lower-cased with punctuation removed
const RULES: [string, RegExp][] = [
  ['all-parents/divorce', /\b(divorc\w*|custody|co parent\w*|separation|child support|alimony)\b/],
  ['all-parents/grief-and-loss', /\b(grief|griev\w*|bereave\w*|funeral|mourning|loss of a|losing a (parent|loved|child)|death)\b/],
  ['special-needs/autism', /\b(autis\w*|aba therapy|asperger\w*)\b/],
  ['special-needs/add-and-adhd', /\b(adhd|attention deficit)\b/],
  ['pregnancy/prenatal-health', /\b(pregnan\w*|prenatal|maternity|expecting (mom|mother)s?)\b/],
  ['baby/baby-care', /\b(newborns?|infants?|bab(y|ies)|diaper\w*|nursery|postpartum)\b/],
  ['toddler/development-and-health', /\b(toddlers?)\b/],
  ['teenager/education', /\b(college|university|sat|scholarships?|career|careers|degree|masters|internship)\b/],
  ['teenager/parenting-teens', /\b(teen\w*|adolescen\w*)\b/],
  ['elementary/technology-and-media', /\b(screen time|online|internet|technology|tech|apps?|video games?|gaming|social media|smartphones?|cyber\w*|digital|computer|coding)\b/],
  ['elementary/education', /\b(school\w*|learning|homework|teachers?|students?|education\w*|reading|tutor\w*|classroom|study\w*|kindergarten|stem|math|homeschool\w*)\b/],
  ['all-parents/family-life', /\b(dishwasher|gutter\w*|plumb\w*|roof\w*|hvac|renovat\w*|remodel\w*|decor\w*|furniture|moving|move|declutter\w*|organi[sz]\w*|clean\w*|laundry|garden\w*|backyard|kitchen|bedroom|home improvement\w*|house|home|pets?|dogs?|cats?|puppy)\b/],
  ['all-parents/nutrition', /\b(nutrition\w*|recipes?|meals?|diet\w*|vitamins?|cook\w*|eating|food\w*|snacks?|lunch\w*|breakfast|picky eater\w*|vegan|vegetables?)\b/],
  ['all-parents/financial-planning-and-budgeting', /\b(money|budget\w*|saving|savings|financ\w*|insurance|coupons?|estate plan\w*|loans?|debt|invest\w*|side hustles?|tax\w*|mortgage|afford\w*|frugal|income|wills?)\b/],
  ['all-parents/safety', /\b(safe|safety|accidents?|injur\w*|security|protect\w*|concussions?|emergenc\w*|childproof\w*|hazards?|car seats?|drowning|first aid)\b/],
  ['all-parents/health-and-wellness', /\b(health\w*|fitness|fit|mental|stress\w*|anxiety|depress\w*|dental|dentist\w*|orthodon\w*|teeth|braces|glasses|vision|sleep\w*|doctors?|pediatric\w*|therap\w*|wellness|self care|addiction|allerg\w*|illness|skin|exercise|yoga|immun\w*|vaccin\w*|hearing|posture|pain)\b/],
  ['all-parents/partnerships-and-marriage', /\b(marriage|married|husbands?|wife|spouse|relationship\w*|engagement|wedding\w*|date night|romance|couples?)\b/],
  ['all-parents/green-living', /\b(eco|sustainab\w*|green|organic|environment\w*|recycl\w*|solar|zero waste)\b/],
  ['all-parents/values-and-beliefs', /\b(faith|pray\w*|religio\w*|kindness|gratitude|values|rosary|church|spiritual\w*|manners|respect)\b/],
  ['all-parents/family-life', /\b(vacations?|travel\w*|trips?|holidays?|christmas|halloween|gifts?|activit\w*|play\w*|fun|birthdays?|part(y|ies)|summer|winter|toys?|games?|crafts?|outdoor\w*|camping|family (time|night|photo\w*)|photos?|traditions?|busy|entertain\w*|hobb\w*|movies?|books?|music|sports?|wardrobe|clothes|clothing|fashion|shoes|footwear|shopping)\b/],
  ['all-parents/parenting', /\b(disciplin\w*|parenting|parents?|raising|behavio\w*|moms?|mothers?|motherhood|dads?|fathers?|fatherhood|kids?|child\w*|sibling\w*|nann(y|ies)|babysitters?|childcare|daycare)\b/],
]
const cats = new Map(((await pg.query(`select id, path from categories`)).rows as any[]).map((c) => [c.path, c.id]))
for (const [p] of RULES) if (!cats.has(p)) throw new Error('unknown topic ' + p)
const posts = (await pg.query(`select id, title from posts where topic_source='auto' and primary_category_id=$1`, [cats.get('all-parents')])).rows as any[]
const tally = new Map<string, number>()
let n = 0
for (const p of posts) {
  const t = ' ' + String(p.title).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ') + ' '
  const hit = RULES.find(([, re]) => re.test(t))
  tally.set(hit ? hit[0] : '(stays generic)', (tally.get(hit ? hit[0] : '(stays generic)') ?? 0) + 1)
  if (!hit) { if (dry && n++ < 40) console.log('  generic: ' + p.title.slice(0, 90)); continue }
  if (!dry) await payload.update({ collection: 'posts', id: p.id, data: { primaryCategory: cats.get(hit[0]), categories: [cats.get(hit[0])], topicSource: 'auto' }, context: { skipRevalidate: true }, depth: 0 })
}
console.log(`${dry ? 'would refile' : 'refiled'} ${posts.length - (tally.get('(stays generic)') ?? 0)} of ${posts.length}`)
console.log([...tally.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${String(v).padStart(5)}  ${k}`).join('\n'))
process.exit(0)

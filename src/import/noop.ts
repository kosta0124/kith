/* Opens Payload once so the dev schema is pushed to the database. */
import { getPayload } from 'payload'
import config from '../payload.config'
const p = await getPayload({ config })
console.log('schema ok, users:', (await p.count({ collection: 'users' })).totalDocs)
process.exit(0)
